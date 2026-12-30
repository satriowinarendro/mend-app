import { captureCapacityLog } from "../../../storage/journalRepository";
import {
  applyReminderCapacityCommand,
  ReminderUnavailableError,
} from "../guardedReminderCapacity";
import { reminderOpenBridge } from "../reminderOpenBridge";
import { createHash } from "node:crypto";
import { resolveReminderGroup } from "../resolveReminderGroup";
import { withProtectedDatabase } from "../../../storage/database";
import { migrateDatabase } from "../../../storage/migrations";
import {
  createPlan,
  editPlan,
  recordPlanOutcome,
  canSnoozePlanReminder,
  snoozePlanReminder,
} from "../../../storage/planRepository";
import { applyM1Command } from "../../../storage/m1Repository";
import { createTestDatabase } from "../../../storage/__tests__/sqliteTestAdapter";
import type { PlanDraft } from "../../../features/plans/types";
import { reminders } from "../nativeReminders";
import {
  deleteTransitionReminder,
  listTransitionReminders,
  saveTransitionReminder,
} from "../../../storage/transitionReminderRepository";
import {
  readReminderState,
  readReminderCoverage,
  readTransitionReminderState,
  reconcileReminders,
} from "../reminderCoordinator";
import {
  performReminderAction,
  reminderPresentation,
  settleReminderSave,
  settleTransitionReminderSave,
  transitionReminderPresentation,
} from "../reminderUi";

jest.mock("../../../storage/database", () => ({
  withProtectedDatabase: jest.fn(),
}));
jest.mock("expo-crypto", () => {
  const crypto =
    jest.requireActual<typeof import("node:crypto")>("node:crypto");
  return {
    randomUUID: crypto.randomUUID,
    CryptoDigestAlgorithm: { SHA256: "SHA-256" },
    digestStringAsync: async (_algorithm: string, value: string) =>
      crypto.createHash("sha256").update(value).digest("hex"),
  };
});
jest.mock("../nativeReminders", () => ({
  reminders: {
    capabilities: jest.fn(),
    createChannel: jest.fn(),
    requestNotifications: jest.fn(),
    openExactAlarmSettings: jest.fn(),
    openNotificationSettings: jest.fn(),
    schedule: jest.fn(),
    cancel: jest.fn(),
    cancelAll: jest.fn(),
  },
}));

let fixture: ReturnType<typeof createTestDatabase>;
const draft: PlanDraft = {
  title: "Fictional plan",
  day: "2026-12-22",
  time: 840,
  weekdays: [],
  promise: false,
  reminderTime: 780,
};

beforeEach(async () => {
  jest.useFakeTimers();
  jest.setSystemTime(new Date(2026, 11, 21, 12));
  jest.resetAllMocks();
  jest.mocked(reminders.capabilities).mockResolvedValue({
    exactAlarms: true,
    notifications: "available",
  });
  jest.mocked(reminders.schedule).mockResolvedValue("scheduled");
  jest.mocked(reminders.cancel).mockResolvedValue(true);
  jest.mocked(reminders.cancelAll).mockResolvedValue(true);
  jest.mocked(reminders.createChannel).mockResolvedValue(true);
  jest.mocked(reminders.requestNotifications).mockResolvedValue();
  jest.mocked(reminders.openExactAlarmSettings).mockResolvedValue(true);
  jest.mocked(reminders.openNotificationSettings).mockResolvedValue(true);
  fixture = createTestDatabase();
  await migrateDatabase(fixture.db, true);
  jest
    .mocked(withProtectedDatabase)
    .mockImplementation((operation) => operation(fixture.db));
});

afterEach(() => {
  fixture.close();
  jest.useRealTimers();
});

it("F07/F11: only explicit choices activate delivery; multiple plans stay independent", async () => {
  const legacy = await createPlan(draft, "legacy");
  const first = await createPlan(draft, "first", undefined, true);
  const second = await createPlan(draft, "second", undefined, true);
  const repeating = await createPlan(
    { ...draft, weekdays: [2] },
    "repeat",
    undefined,
    true,
  );
  expect(await readReminderState(legacy.ref)).toBe("dormant");
  expect(await readReminderState(repeating.ref)).toBe("scheduled");
  expect(await readReminderState(first.ref)).toBe("scheduled");
  expect(await readReminderState(second.ref)).toBe("scheduled");
  expect(reminders.cancelAll).not.toHaveBeenCalled();
  expect(reminders.cancel).not.toHaveBeenCalled();
  const scheduled = jest
    .mocked(reminders.schedule)
    .mock.calls.map(([ref]) => ref);
  expect(scheduled.slice(0, 2)).toEqual([first.ref, second.ref]);
  expect(
    scheduled.filter((ref) => ref.startsWith(repeating.planId + "~")),
  ).toHaveLength(5);
  const editedLegacy = await editPlan(
    legacy.ref,
    { ...draft, title: "Edited" },
    "this",
    legacy.revision,
    "edit-legacy",
  );
  expect(await readReminderState(editedLegacy.ref)).toBe("dormant");
  await editPlan(
    legacy.ref,
    draft,
    "this",
    editedLegacy.revision,
    "activate",
    true,
  );
  expect(await readReminderState(legacy.ref)).toBe("scheduled");
});

it("F07: moving and completing a plan cancel its old slot only, preserving other plans and deadline", async () => {
  const first = await createPlan(draft, "first", undefined, true);
  const second = await createPlan(draft, "second", undefined, true);
  jest.mocked(reminders.schedule).mockClear();
  const moved = await editPlan(
    first.ref,
    { ...draft, day: "2026-12-23" },
    "this",
    first.revision,
    "move",
  );
  expect(moved.time).toBe(draft.time);
  expect(reminders.cancel).toHaveBeenCalledWith(first.ref);
  expect(reminders.cancel).not.toHaveBeenCalledWith(second.ref);
  expect(
    jest.mocked(reminders.schedule).mock.calls.map(([ref]) => ref),
  ).toEqual([first.ref]);
  await recordPlanOutcome(first.ref, "kept", moved.revision, "kept");
  expect(await readReminderState(first.ref)).toBe("dormant");
  expect(await readReminderState(second.ref)).toBe("scheduled");
  expect(reminders.cancelAll).not.toHaveBeenCalled();
});

it("F07/F11: failed cancellation blocks unsafe writes; failed scheduling preserves the saved plan", async () => {
  const first = await createPlan(draft, "first", undefined, true);
  jest.mocked(reminders.cancel).mockResolvedValue(false);
  await expect(
    recordPlanOutcome(first.ref, "cancelled", first.revision, "cancel"),
  ).rejects.toThrow("safely");
  expect(
    fixture.native
      .prepare("SELECT outcome FROM plan_occurrences WHERE id = ?")
      .get(first.ref),
  ).toMatchObject({ outcome: null });
  jest.mocked(reminders.cancel).mockResolvedValue(true);
  jest.mocked(reminders.schedule).mockResolvedValue("failed");
  const second = await createPlan(draft, "second", undefined, true);
  expect(await readReminderState(second.ref)).toBe("needs_attention");
  expect(
    fixture.native
      .prepare("SELECT id FROM plan_occurrences WHERE id = ?")
      .get(second.ref),
  ).toMatchObject({ id: second.ref });
});

it("F05b/F11: both explicit pauses and rest block eligible personal plans; resume preserves intent", async () => {
  const first = await createPlan(draft, "first", undefined, true);
  await applyM1Command({ type: "setPause", scope: "contact", endsAt: null });
  expect(reminders.cancelAll).toHaveBeenCalledTimes(1);
  expect(await readReminderState(first.ref)).toBe("paused");
  await applyM1Command({ type: "setPause", scope: "full", endsAt: null });
  await applyM1Command({ type: "endPause", scope: "contact" });
  expect(await readReminderState(first.ref)).toBe("paused");
  await applyM1Command({ type: "endPause", scope: "full" });
  expect(await readReminderState(first.ref)).toBe("scheduled");
  jest.setSystemTime(new Date(2026, 11, 22, 10));
  await applyM1Command({
    type: "setDayChoice",
    day: "2026-12-22",
    dayType: null,
    rest: true,
  });
  expect(await readReminderState(first.ref)).toBe("paused");
  await applyM1Command({
    type: "setDayChoice",
    day: "2026-12-22",
    dayType: null,
    rest: false,
  });
  expect(await readReminderState(first.ref)).toBe("scheduled");
});

it("F11: repairs only future requests without prompting, and consumed slots stay terminal", async () => {
  const first = await createPlan(draft, "first", undefined, true);
  jest.mocked(reminders.schedule).mockClear().mockResolvedValue("consumed");
  await reconcileReminders();
  expect(await readReminderState(first.ref)).toBe("expired");
  jest.setSystemTime(new Date(2026, 11, 22, 13, 1));
  jest.mocked(reminders.schedule).mockClear();
  await reconcileReminders();
  expect(reminders.schedule).not.toHaveBeenCalled();
  expect(reminders.requestNotifications).not.toHaveBeenCalled();
  expect(reminders.openExactAlarmSettings).not.toHaveBeenCalled();
  expect(await readReminderState(first.ref)).toBe("expired");
});

it("F11: a changed time zone requires an explicit reminder edit", async () => {
  const first = await createPlan(draft, "first", undefined, true);
  fixture.native
    .prepare("UPDATE plan_reminder_intents SET zone = ? WHERE ref = ?")
    .run("Different/Zone", first.ref);
  await reconcileReminders();
  expect(await readReminderState(first.ref)).toBe("zone_changed");
  const edited = await editPlan(
    first.ref,
    draft,
    "this",
    first.revision,
    "review",
    true,
  );
  expect(await readReminderState(edited.ref)).toBe("scheduled");
  expect(
    fixture.native
      .prepare("SELECT zone FROM plan_reminder_intents WHERE ref = ?")
      .get(first.ref),
  ).toMatchObject({ zone: Intl.DateTimeFormat().resolvedOptions().timeZone });
});

it("F11: notification permission is requested only for an explicit saved choice and denial keeps the plan", async () => {
  jest.mocked(reminders.capabilities).mockResolvedValue({
    exactAlarms: false,
    notifications: "permission_required",
  });
  const first = await createPlan(draft, "first", undefined, true);
  expect(await settleReminderSave(first.ref, false)).toBe("needs_attention");
  expect(reminders.requestNotifications).not.toHaveBeenCalled();
  expect(await settleReminderSave(first.ref, true)).toBe("needs_attention");
  expect(reminders.requestNotifications).toHaveBeenCalledTimes(1);
  expect(reminders.openExactAlarmSettings).not.toHaveBeenCalled();
  expect(await reminderPresentation(first.ref)).toEqual({
    state: "needs_attention",
    action: "notification_settings",
  });
  expect(await performReminderAction("notification_settings")).toBe(true);
  expect(reminders.openNotificationSettings).toHaveBeenCalledTimes(1);
  jest
    .mocked(reminders.capabilities)
    .mockResolvedValue({ exactAlarms: false, notifications: "available" });
  expect(await reminderPresentation(first.ref)).toEqual({
    state: "needs_attention",
    action: "exact_settings",
  });
  expect(await performReminderAction("exact_settings")).toBe(true);
  jest
    .mocked(reminders.capabilities)
    .mockResolvedValue({ exactAlarms: true, notifications: "available" });
  await reconcileReminders();
  expect(await reminderPresentation(first.ref)).toEqual({
    state: "scheduled",
    action: null,
  });
});

it("F11: relative reminders can fire before the due date and follow only actual due or offset changes", async () => {
  const relative: PlanDraft = {
    ...draft,
    day: "2026-12-24",
    time: 30,
    reminderTime: null,
    reminderOffsetMinutes: 1440,
  };
  const first = await createPlan(relative, "relative", undefined, true);
  const trigger = first.fixedInstant! - 1440 * 60_000;
  expect(first.reminderOffsetMinutes).toBe(1440);
  expect(reminders.schedule).toHaveBeenCalledWith(
    first.ref,
    trigger,
    expect.any(Number),
    "plan",
  );
  const intent = () =>
    fixture.native
      .prepare(
        "SELECT trigger_ms, expires_ms, zone FROM plan_reminder_intents WHERE ref = ?",
      )
      .get(first.ref);
  const original = intent();
  // Simulate an existing fixed deadline in another zone, and an exact
  // activation receipt whose timestamp must survive a title-only edit.
  fixture.native
    .prepare(
      "UPDATE plan_versions SET fixed_ms = fixed_ms + 18000000, zone = 'Other/Zone' WHERE plan_id = ?",
    )
    .run(first.planId);
  const renamed = await editPlan(
    first.ref,
    { ...relative, title: "Renamed" },
    "this",
    first.revision,
    "rename",
  );
  expect(renamed.fixedInstant).toBe(first.fixedInstant! + 18_000_000);
  expect(renamed.fixedZone).toBe("Other/Zone");
  expect(intent()).toEqual(original);
  const activated = await editPlan(
    first.ref,
    { ...relative, title: "Renamed" },
    "this",
    renamed.revision,
    "activate",
    true,
  );
  expect(intent()).toMatchObject({
    trigger_ms: activated.fixedInstant! - 1440 * 60_000,
  });
  const moved = await editPlan(
    first.ref,
    { ...relative, time: 60 },
    "this",
    activated.revision,
    "move",
  );
  expect(intent()).toMatchObject({
    trigger_ms: moved.fixedInstant! - 1440 * 60_000,
  });
  const due = await editPlan(
    first.ref,
    { ...relative, time: 60, reminderOffsetMinutes: 0 },
    "this",
    moved.revision,
    "due",
  );
  expect(intent()).toMatchObject({ trigger_ms: due.fixedInstant });
  const removed = await editPlan(
    first.ref,
    {
      ...relative,
      day: null,
      time: null,
      reminderOffsetMinutes: undefined,
    },
    "this",
    due.revision,
    "later",
  );
  expect(removed.reminderOffsetMinutes).toBeUndefined();
  expect(intent()).toBeUndefined();
  expect(await readReminderState(first.ref)).toBe("dormant");
});

it("F11: changing dormant preferences does not activate one-off or repeating reminders", async () => {
  const relative: PlanDraft = {
    ...draft,
    reminderTime: null,
    reminderOffsetMinutes: 60,
  };
  const first = await createPlan(draft, "legacy");
  const changed = await editPlan(
    first.ref,
    relative,
    "this",
    first.revision,
    "change",
  );
  expect(await readReminderState(changed.ref)).toBe("dormant");
  const repeating = await createPlan(
    { ...relative, weekdays: [2] },
    "repeat-relative",
  );
  expect(repeating.reminderOffsetMinutes).toBe(60);
  expect(await readReminderState(repeating.ref)).toBe("dormant");
  expect(reminders.schedule).not.toHaveBeenCalled();
});

it("F11: a legacy reminder keeps its wall time when only the due time changes", async () => {
  const first = await createPlan(draft, "legacy-active", undefined, true);
  const stored = () =>
    fixture.native
      .prepare(
        "SELECT trigger_ms, expires_ms, zone FROM plan_reminder_intents WHERE ref = ?",
      )
      .get(first.ref);
  const initial = stored();
  const edited = await editPlan(
    first.ref,
    { ...draft, time: 900 },
    "this",
    first.revision,
    "due-only",
  );
  expect(stored()).toEqual(initial);
  const moved = await editPlan(
    first.ref,
    { ...draft, day: "2026-12-23", time: 900 },
    "this",
    edited.revision,
    "date-only",
  );
  expect(stored()).toMatchObject({
    trigger_ms: new Date("2026-12-23T13:00:00").getTime(),
  });
  expect(moved.reminderTime).toBe(780);
  expect(moved.reminderOffsetMinutes).toBeUndefined();
});

it("F05b/F11: a relative alert observes rest on the trigger day", async () => {
  jest.setSystemTime(new Date(2026, 11, 23, 0, 1));
  const relative: PlanDraft = {
    ...draft,
    day: "2026-12-24",
    time: 30,
    reminderTime: null,
    reminderOffsetMinutes: 1440,
  };
  await applyM1Command({
    type: "setDayChoice",
    day: "2026-12-23",
    dayType: null,
    rest: true,
  });
  const first = await createPlan(relative, "relative-rest", undefined, true);
  expect(await readReminderState(first.ref)).toBe("paused");
  expect(reminders.schedule).not.toHaveBeenCalled();
  await applyM1Command({
    type: "setDayChoice",
    day: "2026-12-23",
    dayType: null,
    rest: false,
  });
  expect(await readReminderState(first.ref)).toBe("scheduled");
});

it("F07/F11: repeating reminders roll over a bounded alert horizon, including long offsets", async () => {
  const recurring: PlanDraft = {
    ...draft,
    day: "2027-12-20",
    time: 600,
    weekdays: [1, 3],
    reminderTime: null,
    reminderOffsetMinutes: 52 * 7 * 24 * 60,
  };
  const first = await createPlan(recurring, "long", undefined, true);
  const rows = () =>
    fixture.native
      .prepare(
        "SELECT r.ref, r.trigger_ms, o.source_day FROM plan_reminder_intents r JOIN plan_occurrences o ON o.id = r.ref WHERE o.plan_id = ? ORDER BY r.trigger_ms",
      )
      .all(first.planId) as {
      ref: string;
      trigger_ms: number;
      source_day: string;
    }[];
  const initial = rows();
  expect(initial.length).toBeGreaterThan(5);
  expect(initial.length).toBeLessThan(12);
  expect(initial.every((r) => r.trigger_ms > Date.now())).toBe(true);
  const end = new Date(2027, 0, 20).getTime();
  expect(initial.every((r) => r.trigger_ms < end)).toBe(true);
  jest.setSystemTime(new Date(2027, 0, 15, 12));
  await reconcileReminders();
  const later = rows();
  expect(later.length).toBeGreaterThan(initial.length);
  expect(later.filter((r) => r.trigger_ms > Date.now()).length).toBeLessThan(
    12,
  );
  expect(new Set(later.map((r) => r.ref)).size).toBe(later.length);
});

it("F07/F11: snoozing one occurrence keeps due, outcome, preference and siblings unchanged", async () => {
  const recurring: PlanDraft = { ...draft, weekdays: [2, 3] };
  const first = await createPlan(recurring, "repeat", undefined, true);
  const sibling = await createPlan(draft, "sibling", undefined, true);
  const read = () =>
    fixture.native
      .prepare(
        "SELECT ref, trigger_ms, expires_ms, snooze_ms FROM plan_reminder_intents ORDER BY ref",
      )
      .all() as {
      ref: string;
      trigger_ms: number;
      expires_ms: number;
      snooze_ms: number | null;
    }[];
  const before = read();
  expect(await canSnoozePlanReminder(first.ref)).toBe(true);
  jest.mocked(reminders.cancel).mockClear();
  const snoozed = await snoozePlanReminder(first.ref, first.revision, "snooze");
  const changed = read().find((r) => r.ref === first.ref)!;
  expect(changed.snooze_ms).toBe(changed.trigger_ms + 600_000);
  expect(snoozed.reminderSnoozeInstant).toBe(changed.snooze_ms);
  expect(snoozed).toMatchObject({
    day: first.day,
    time: first.time,
    outcome: null,
    reminderTime: first.reminderTime,
  });
  expect(read().filter((r) => r.ref !== first.ref)).toEqual(
    before.filter((r) => r.ref !== first.ref),
  );
  expect(reminders.cancel).toHaveBeenCalledWith(first.ref);
  expect(reminders.cancel).not.toHaveBeenCalledWith(sibling.ref);
  expect(await snoozePlanReminder(first.ref, first.revision, "snooze")).toEqual(
    snoozed,
  );
  await expect(
    snoozePlanReminder(first.ref, first.revision, "stale"),
  ).rejects.toThrow("changed");
  await recordPlanOutcome(first.ref, "kept", snoozed.revision, "kept");
  expect(read().some((r) => r.ref === first.ref)).toBe(false);
  expect(read().some((r) => r.ref === sibling.ref)).toBe(true);
});

it("F05b/F11: snooze requires current permission and respects pause and expiry", async () => {
  const first = await createPlan(draft, "one", undefined, true);
  jest
    .mocked(reminders.capabilities)
    .mockResolvedValue({ exactAlarms: false, notifications: "available" });
  expect(await canSnoozePlanReminder(first.ref)).toBe(false);
  await expect(
    snoozePlanReminder(first.ref, first.revision, "denied"),
  ).rejects.toThrow("cannot");
  jest
    .mocked(reminders.capabilities)
    .mockResolvedValue({ exactAlarms: true, notifications: "available" });
  await applyM1Command({ type: "setPause", scope: "contact", endsAt: null });
  expect(await canSnoozePlanReminder(first.ref)).toBe(false);
  await applyM1Command({ type: "endPause", scope: "contact" });
  jest.setSystemTime(new Date(2026, 11, 22, 13, 55));
  expect(await canSnoozePlanReminder(first.ref)).toBe(false);
  await expect(
    snoozePlanReminder(first.ref, first.revision, "late"),
  ).rejects.toThrow("cannot");
});

it("F07: editing a series preserves addressed exceptions and their snoozes", async () => {
  const repeating = await createPlan(
    { ...draft, weekdays: [2, 3] },
    "repeat",
    undefined,
    true,
  );
  const tomorrow = repeating.planId + "~2026-12-23";
  const exception = await editPlan(
    tomorrow,
    { ...draft, day: "2026-12-24", weekdays: [2, 3] },
    "this",
    repeating.revision,
    "exception",
  );
  const snoozed = await snoozePlanReminder(
    tomorrow,
    exception.revision,
    "snooze-exception",
  );
  const updated = await editPlan(
    repeating.ref,
    { ...draft, weekdays: [2, 3], reminderTime: 800 },
    "future",
    snoozed.revision,
    "future",
  );
  const stored = fixture.native
    .prepare("SELECT snooze_ms FROM plan_reminder_intents WHERE ref = ?")
    .get(tomorrow);
  expect(stored).toMatchObject({ snooze_ms: snoozed.reminderSnoozeInstant });
  expect(updated.reminderTime).toBe(800);
});

it("F05/F11: transitions start empty and private slots survive contact pause but not full pause", async () => {
  expect(await listTransitionReminders()).toEqual([]);
  const plan = await createPlan(draft, "plan", undefined, true);
  const transition = await saveTransitionReminder(
    {
      label: "Private synthetic label",
      minute: 780,
      weekdays: [2, 4],
      enabled: true,
    },
    "transition",
  );
  expect(await readTransitionReminderState(transition.id)).toBe("scheduled");
  const calls = jest.mocked(reminders.schedule).mock.calls;
  expect(
    calls.some(
      ([ref, , , kind]) =>
        ref.startsWith(transition.id + "~") && kind === "transition",
    ),
  ).toBe(true);
  expect(
    calls.some(([ref, , , kind]) => ref === plan.ref && kind === "plan"),
  ).toBe(true);
  expect(JSON.stringify(calls)).not.toContain("Private synthetic label");
  await applyM1Command({ type: "setPause", scope: "contact", endsAt: null });
  expect(await readReminderState(plan.ref)).toBe("paused");
  expect(await readTransitionReminderState(transition.id)).toBe("scheduled");
  await applyM1Command({ type: "setPause", scope: "full", endsAt: null });
  expect(await readTransitionReminderState(transition.id)).toBe("paused");
  await applyM1Command({ type: "endPause", scope: "full" });
  expect(await readTransitionReminderState(transition.id)).toBe("scheduled");
  expect(await readReminderState(plan.ref)).toBe("paused");
  expect(reminders.requestNotifications).not.toHaveBeenCalled();
});

it("F11: transition permission denial preserves settings, and explicit edits and deletion are scoped", async () => {
  jest.mocked(reminders.capabilities).mockResolvedValue({
    exactAlarms: false,
    notifications: "permission_required",
  });
  const draft = { label: "", minute: 600, weekdays: [1, 3], enabled: true };
  const first = await saveTransitionReminder(draft, "first");
  const second = await saveTransitionReminder(
    { ...draft, label: "Second" },
    "second",
  );
  expect(await readTransitionReminderState(first.id)).toBe("needs_attention");
  expect(await settleTransitionReminderSave(first.id, false)).toBe(
    "needs_attention",
  );
  expect(reminders.requestNotifications).not.toHaveBeenCalled();
  expect(await settleTransitionReminderSave(first.id, true)).toBe(
    "needs_attention",
  );
  expect(reminders.requestNotifications).toHaveBeenCalledTimes(1);
  expect(await transitionReminderPresentation(first.id)).toEqual({
    state: "needs_attention",
    action: "notification_settings",
  });
  jest
    .mocked(reminders.capabilities)
    .mockResolvedValue({ exactAlarms: true, notifications: "available" });
  await reconcileReminders();
  expect(await readTransitionReminderState(first.id)).toBe("scheduled");
  jest.mocked(reminders.cancel).mockClear();
  const disabled = await saveTransitionReminder(
    { ...draft, enabled: false },
    "disable",
    first,
  );
  expect(await readTransitionReminderState(first.id)).toBe("dormant");
  expect(await readTransitionReminderState(second.id)).toBe("scheduled");
  expect(
    jest
      .mocked(reminders.cancel)
      .mock.calls.every(([ref]) => ref.startsWith(first.id + "~")),
  ).toBe(true);
  expect(
    await saveTransitionReminder(
      { ...draft, enabled: false },
      "disable",
      first,
    ),
  ).toEqual(disabled);
  await expect(saveTransitionReminder(draft, "stale", first)).rejects.toThrow(
    "changed",
  );
  await deleteTransitionReminder(first.id, disabled.revision, "delete");
  await deleteTransitionReminder(first.id, disabled.revision, "delete");
  expect((await listTransitionReminders()).map((s) => s.id)).toEqual([
    second.id,
  ]);
});

it("F11: failed transition cancellation prevents an unsafe edit or deletion", async () => {
  const draft = {
    label: "Synthetic",
    minute: 780,
    weekdays: [2],
    enabled: true,
  };
  const first = await saveTransitionReminder(draft, "create");
  jest.mocked(reminders.cancel).mockResolvedValue(false);
  await expect(
    saveTransitionReminder({ ...draft, minute: 800 }, "edit", first),
  ).rejects.toThrow("safely");
  await expect(
    deleteTransitionReminder(first.id, first.revision, "delete"),
  ).rejects.toThrow("safely");
  expect(await listTransitionReminders()).toEqual([first]);
});

it("F11: transition refresh prepares future local dates only and never creates a capacity event", async () => {
  const schedule = await saveTransitionReminder(
    { label: "Synthetic", minute: 780, weekdays: [1], enabled: true },
    "create",
  );
  const rows = () =>
    fixture.native
      .prepare(
        "SELECT ref, trigger_ms FROM transition_reminder_intents WHERE schedule_id = ? ORDER BY trigger_ms",
      )
      .all(schedule.id) as { ref: string; trigger_ms: number }[];
  const initial = rows();
  expect(initial).toHaveLength(5);
  expect(initial.every((r) => r.trigger_ms > Date.now())).toBe(true);
  jest.setSystemTime(new Date(2027, 0, 15, 12));
  await reconcileReminders();
  expect(rows().length).toBeGreaterThan(initial.length);
  expect(
    fixture.native.prepare("SELECT count(*) AS n FROM capacity_events").get(),
  ).toMatchObject({ n: 0 });
});

function openMember(ref: string, trigger: number) {
  return {
    slot: createHash("sha256").update(ref, "utf8").digest("hex"),
    trigger,
  };
}

it("F11: a gated group resolves only current eligible plan and private transition members", async () => {
  const ordinary = await createPlan(draft, "ordinary", undefined, true);
  const promise = await createPlan(
    { ...draft, promise: true },
    "promise",
    undefined,
    true,
  );
  const transition = await saveTransitionReminder(
    {
      label: "Synthetic transition",
      minute: 780,
      weekdays: [2],
      enabled: true,
    },
    "transition",
  );
  const trigger = new Date(2026, 11, 22, 13).getTime();
  const members = [
    openMember(ordinary.ref, trigger),
    openMember(promise.ref, trigger),
    openMember(transition.id + "~2026-12-22", trigger),
  ];
  expect(await resolveReminderGroup(async () => members)).toEqual([]);
  jest.setSystemTime(trigger + 60_000);
  const targets = await resolveReminderGroup(async () => members);
  expect(targets.map((target) => target.kind)).toEqual([
    "plan",
    "plan",
    "transition",
  ]);
  expect(targets[0]).toMatchObject({
    kind: "plan",
    ref: promise.ref,
    promise: true,
  });
  await applyM1Command({ type: "setPause", scope: "contact", endsAt: null });
  expect(await resolveReminderGroup(async () => members)).toEqual([
    expect.objectContaining({ kind: "transition", id: transition.id }),
  ]);
  await applyM1Command({ type: "setPause", scope: "full", endsAt: null });
  expect(await resolveReminderGroup(async () => members)).toEqual([]);
  await applyM1Command({ type: "endPause", scope: "full" });
  await applyM1Command({ type: "endPause", scope: "contact" });
  await recordPlanOutcome(promise.ref, "kept", promise.revision, "kept");
  await deleteTransitionReminder(transition.id, transition.revision, "delete");
  expect(await resolveReminderGroup(async () => members)).toEqual([
    expect.objectContaining({ kind: "plan", ref: ordinary.ref }),
  ]);
  jest
    .mocked(reminders.capabilities)
    .mockResolvedValue({ exactAlarms: false, notifications: "available" });
  expect(await resolveReminderGroup(async () => members)).toEqual([]);
  jest
    .mocked(reminders.capabilities)
    .mockResolvedValue({ exactAlarms: true, notifications: "available" });
  jest.setSystemTime(trigger + 60 * 60_000);
  expect(await resolveReminderGroup(async () => members)).toEqual([]);
});

it("F11: edited alert times and mismatched opaque slots cannot resolve an old group", async () => {
  const plan = await createPlan(draft, "plan", undefined, true);
  const trigger = new Date(2026, 11, 22, 13).getTime();
  const members = [openMember(plan.ref, trigger)];
  await editPlan(
    plan.ref,
    { ...draft, reminderTime: 800 },
    "this",
    plan.revision,
    "move",
  );
  jest.setSystemTime(trigger + 60_000);
  expect(await resolveReminderGroup(async () => members)).toEqual([]);
  expect(
    await resolveReminderGroup(async () => [{ slot: "not-a-hash", trigger }]),
  ).toEqual([]);
});

it("F11: an activated recurring alert beyond the window remains enabled and is prepared on refresh", async () => {
  jest.mocked(reminders.capabilities).mockResolvedValue({
    exactAlarms: false,
    notifications: "permission_required",
  });
  const plan = await createPlan(
    {
      ...draft,
      day: "2027-03-01",
      weekdays: [1],
    },
    "distant",
    undefined,
    true,
  );
  expect(await readReminderState(plan.ref)).toBe("outside_horizon");
  expect(reminders.schedule).not.toHaveBeenCalled();
  await settleReminderSave(plan.ref, true);
  expect(reminders.requestNotifications).toHaveBeenCalledTimes(1);
  jest
    .mocked(reminders.capabilities)
    .mockResolvedValue({ exactAlarms: true, notifications: "available" });
  jest.setSystemTime(new Date(2027, 1, 10, 12));
  await reconcileReminders();
  expect(await readReminderState(plan.ref)).toBe("scheduled");
});

it("F11: a transition capacity write rechecks native membership and pauses on the same protected queue", async () => {
  const schedule = await saveTransitionReminder(
    { label: "Synthetic", minute: 780, weekdays: [2], enabled: true },
    "transition",
  );
  const trigger = new Date(2026, 11, 22, 13).getTime();
  const members = [openMember(schedule.id + "~2026-12-22", trigger)];
  const selected = { id: schedule.id, revision: schedule.revision, trigger };
  const native = jest
    .spyOn(reminderOpenBridge, "resolve")
    .mockResolvedValue(members);
  let pending: Promise<unknown> = Promise.resolve();
  jest.mocked(withProtectedDatabase).mockImplementation((operation) => {
    const result = pending.then(() => operation(fixture.db));
    pending = result.catch(() => undefined);
    return result;
  });
  try {
    jest.setSystemTime(trigger + 60_000);
    const first = captureCapacityLog("first", "enough");
    const pause = applyM1Command({
      type: "setPause",
      scope: "full",
      endsAt: null,
    });
    const blocked = applyReminderCapacityCommand("generation", selected, first);
    await pause;
    await expect(blocked).rejects.toBeInstanceOf(ReminderUnavailableError);
    expect(
      fixture.native.prepare("SELECT count(*) AS n FROM capacity_events").get(),
    ).toMatchObject({ n: 0 });
    await applyM1Command({ type: "endPause", scope: "full" });
    const second = captureCapacityLog("second", "low");
    const result = await applyReminderCapacityCommand(
      "generation",
      selected,
      second,
    );
    expect(result.capacityEvents).toHaveLength(1);
    expect(result.capacityEvents[0].level).toBe("low");
    await expect(
      applyReminderCapacityCommand(
        "generation",
        { ...selected, revision: 999 },
        captureCapacityLog("stale", "plenty"),
      ),
    ).rejects.toBeInstanceOf(ReminderUnavailableError);
    expect(
      fixture.native.prepare("SELECT count(*) AS n FROM capacity_events").get(),
    ).toMatchObject({ n: 1 });
    native.mockResolvedValue([]);
    await expect(
      applyReminderCapacityCommand(
        "generation",
        selected,
        captureCapacityLog("invalid", "drained"),
      ),
    ).rejects.toBeInstanceOf(ReminderUnavailableError);
  } finally {
    native.mockRestore();
  }
});

it("F11: coverage records the last full expansion and stops at its prepared date while idle", async () => {
  expect(await readReminderCoverage()).toBeNull();
  await saveTransitionReminder(
    { label: "Synthetic", minute: 780, weekdays: [2], enabled: true },
    "coverage",
  );
  await reconcileReminders();
  expect(await readReminderCoverage()).toEqual({ throughDay: "2027-01-19" });
  jest.setSystemTime(new Date(2027, 1, 15, 12));
  expect(await readReminderCoverage()).toEqual({ throughDay: "2027-01-19" });
  await reconcileReminders();
  expect(await readReminderCoverage()).toEqual({ throughDay: "2027-03-16" });
});

it("keeps restored plan and transition choices inactive until explicitly reviewed", async () => {
  const plan = await createPlan(draft, "review-plan", undefined, true);
  const transition = await saveTransitionReminder(
    { label: "Synthetic", minute: 780, weekdays: [2], enabled: true },
    "review-transition",
  );
  fixture.native.exec(`
    UPDATE plan_versions SET reminder_review_required = 1;
    INSERT OR REPLACE INTO plan_reminder_choices (ref, snooze_ms, review_required)
      SELECT ref, snooze_ms, 1 FROM plan_reminder_intents;
    DELETE FROM plan_reminder_intents;
    UPDATE transition_reminders SET reminder_review_required = 1;
    DELETE FROM transition_reminder_intents;
  `);
  jest.mocked(reminders.schedule).mockClear();
  await reconcileReminders();
  expect(reminders.schedule).not.toHaveBeenCalled();
  const edited = await editPlan(
    plan.ref,
    { ...draft, title: "Renamed" },
    "this",
    plan.revision,
    "rename-review",
  );
  expect(edited.reminderReviewRequired).toBe(true);
  await saveTransitionReminder(
    { label: "Renamed", minute: 780, weekdays: [2], enabled: true },
    "rename-transition",
    { id: transition.id, revision: transition.revision },
  );
  expect(reminders.schedule).not.toHaveBeenCalled();
  await editPlan(
    plan.ref,
    draft,
    "this",
    edited.revision,
    "activate-review",
    true,
  );
  expect(await readReminderState(plan.ref)).toBe("scheduled");
});

it("rejects a stale native tap when a remaining intent requires review", async () => {
  const plan = await createPlan(draft, "stale-review-plan", undefined, true);
  const transition = await saveTransitionReminder(
    { label: "Synthetic", minute: 780, weekdays: [2], enabled: true },
    "stale-review-transition",
  );
  const trigger = new Date(2026, 11, 22, 13).getTime();
  fixture.native.exec(`
    UPDATE plan_versions SET reminder_review_required = 1;
    UPDATE transition_reminders SET reminder_review_required = 1;
  `);
  jest.setSystemTime(trigger + 60_000);
  expect(
    await resolveReminderGroup(async () => [
      openMember(plan.ref, trigger),
      openMember(transition.id + "~2026-12-22", trigger),
    ]),
  ).toEqual([]);
  expect(await canSnoozePlanReminder(plan.ref)).toBe(false);
  expect(await readReminderState(plan.ref)).toBe("dormant");
});
