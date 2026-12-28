import { withProtectedDatabase } from "../../../storage/database";
import { migrateDatabase } from "../../../storage/migrations";
import {
  createPlan,
  editPlan,
  recordPlanOutcome,
} from "../../../storage/planRepository";
import { applyM1Command } from "../../../storage/m1Repository";
import { createTestDatabase } from "../../../storage/__tests__/sqliteTestAdapter";
import type { PlanDraft } from "../../../features/plans/types";
import { reminders } from "../nativeReminders";
import { readReminderState, reconcileReminders } from "../reminderCoordinator";
import {
  performReminderAction,
  reminderPresentation,
  settleReminderSave,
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

it("F07/F11: only an explicit one-time choice activates delivery; multiple plans stay independent", async () => {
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
  expect(await readReminderState(repeating.ref)).toBe("dormant");
  expect(await readReminderState(first.ref)).toBe("scheduled");
  expect(await readReminderState(second.ref)).toBe("scheduled");
  expect(reminders.cancelAll).not.toHaveBeenCalled();
  expect(reminders.cancel).not.toHaveBeenCalled();
  expect(
    jest.mocked(reminders.schedule).mock.calls.map(([ref]) => ref),
  ).toEqual([first.ref, second.ref]);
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
