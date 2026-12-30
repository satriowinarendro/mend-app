import { createHash } from "node:crypto";
import { withProtectedDatabase } from "../../../storage/database";
import { migrateDatabase } from "../../../storage/migrations";
import { applyM1Command } from "../../../storage/m1Repository";
import { createPlan } from "../../../storage/planRepository";
import { saveTransitionReminder } from "../../../storage/transitionReminderRepository";
import { createTestDatabase } from "../../../storage/__tests__/sqliteTestAdapter";
import {
  decodePortableBackup,
  encodePortableBackup,
  readPortableSnapshot,
  stagePortableBackup,
} from "../../../storage/portableBackup";
import { reminders } from "../nativeReminders";
import {
  dailyCheckInPresentation,
  readDailyCheckIn,
  saveDailyCheckIn,
  settleDailyCheckInSave,
} from "../dailyCheckIn";
import { reconcileReminders } from "../reminderCoordinator";
import {
  resolveReminderGroup,
  resolveReminderOpen,
} from "../resolveReminderGroup";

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
    scheduleDaily: jest.fn(),
    cancel: jest.fn(),
    cancelAll: jest.fn(),
  },
}));

let fixture: ReturnType<typeof createTestDatabase>;
const today = "2026-12-21";
const trigger = new Date(2026, 11, 21, 18).getTime();
async function selectPractice() {
  await applyM1Command({
    type: "setPractices",
    ids: ["decisions.01"],
    expectedActiveIds: [],
    confirmed: false,
  });
}
function memberFor(ref: string, time: number) {
  return {
    slot: createHash("sha256").update(ref).digest("hex"),
    trigger: time,
  };
}
function todayRef(): string {
  const row = fixture.native
    .prepare("SELECT ref FROM daily_check_in_intents WHERE day = ?")
    .get(today);
  if (!row) throw new Error("Missing synthetic daily slot");
  return row.ref as string;
}

beforeEach(async () => {
  jest.useFakeTimers();
  jest.setSystemTime(new Date(2026, 11, 21, 12));
  jest.resetAllMocks();
  jest
    .mocked(reminders.capabilities)
    .mockResolvedValue({ exactAlarms: true, notifications: "available" });
  jest.mocked(reminders.schedule).mockResolvedValue("scheduled");
  jest.mocked(reminders.scheduleDaily).mockResolvedValue("scheduled");
  jest.mocked(reminders.cancel).mockResolvedValue(true);
  jest.mocked(reminders.cancelAll).mockResolvedValue(true);
  jest.mocked(reminders.createChannel).mockResolvedValue(true);
  jest.mocked(reminders.requestNotifications).mockResolvedValue();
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

it("F11: daily check-in is opt-in, shares one slot per date, and can be edited or disabled", async () => {
  await selectPractice();
  expect(await readDailyCheckIn()).toEqual({
    enabled: false,
    minute: 1080,
    reviewed: true,
  });
  expect(reminders.scheduleDaily).not.toHaveBeenCalled();
  await saveDailyCheckIn({ enabled: true, minute: 1080 });
  expect(reminders.scheduleDaily).toHaveBeenCalledTimes(30);
  expect(await dailyCheckInPresentation()).toMatchObject({
    state: "scheduled",
    action: null,
    coverageDay: "2027-01-19",
  });
  const ref = todayRef();
  jest.mocked(reminders.scheduleDaily).mockClear();
  await saveDailyCheckIn({ enabled: true, minute: 1140 });
  expect(reminders.cancel).toHaveBeenCalledWith(ref);
  expect(todayRef()).toBe(ref);
  expect(reminders.scheduleDaily).toHaveBeenCalledWith(
    ref,
    new Date(2026, 11, 21, 19).getTime(),
    expect.any(Number),
  );
  await saveDailyCheckIn({ enabled: false, minute: 1140 });
  expect(await dailyCheckInPresentation()).toMatchObject({
    state: "dormant",
    action: null,
    coverageDay: null,
  });
  expect(
    fixture.native
      .prepare("SELECT count(*) n FROM daily_check_in_intents")
      .get(),
  ).toEqual({ n: 0 });
  expect(reminders.requestNotifications).not.toHaveBeenCalled();
});

it("F11: removing the last practice cancels only daily slots and adding one resumes them", async () => {
  await selectPractice();
  const transition = await saveTransitionReminder(
    {
      label: "Synthetic",
      minute: 1000,
      weekdays: [1, 2, 3, 4, 5, 6, 0],
      enabled: true,
    },
    "transition",
  );
  await saveDailyCheckIn({ enabled: true, minute: 1080 });
  const ref = todayRef();
  jest.mocked(reminders.cancel).mockClear();
  jest.mocked(reminders.cancelAll).mockClear();
  jest.mocked(reminders.schedule).mockClear();
  jest.mocked(reminders.scheduleDaily).mockClear();
  await applyM1Command({
    type: "setPractices",
    ids: [],
    expectedActiveIds: ["decisions.01"],
    confirmed: true,
  });
  expect(reminders.cancel).toHaveBeenCalledWith(ref);
  expect(
    jest
      .mocked(reminders.cancel)
      .mock.calls.every(([id]) => !id.startsWith(transition.id)),
  ).toBe(true);
  expect(reminders.cancelAll).not.toHaveBeenCalled();
  expect(reminders.scheduleDaily).not.toHaveBeenCalled();
  expect(reminders.schedule).not.toHaveBeenCalled();
  await applyM1Command({
    type: "setPractices",
    ids: ["decisions.01"],
    expectedActiveIds: [],
    confirmed: false,
  });
  expect(await dailyCheckInPresentation()).toMatchObject({
    state: "scheduled",
  });
  expect(reminders.cancelAll).not.toHaveBeenCalled();
});

it("F11: an already claimed local date does not make later dates appear unavailable", async () => {
  await selectPractice();
  await saveDailyCheckIn({ enabled: true, minute: 1080 });
  const ref = todayRef();
  jest
    .mocked(reminders.scheduleDaily)
    .mockImplementation(async (id) => (id === ref ? "consumed" : "scheduled"));
  await saveDailyCheckIn({ enabled: true, minute: 1140 });
  expect(await dailyCheckInPresentation()).toMatchObject({
    state: "scheduled",
    action: null,
  });
});

it("F11: failed invalidation keeps the previous schedule, and a zone change rebuilds future slots", async () => {
  await selectPractice();
  await saveDailyCheckIn({ enabled: true, minute: 1080 });
  const ref = todayRef();
  jest.mocked(reminders.cancel).mockResolvedValueOnce(false);
  await expect(
    saveDailyCheckIn({ enabled: false, minute: 1080 }),
  ).rejects.toThrow("safely");
  expect(await readDailyCheckIn()).toMatchObject({
    enabled: true,
    minute: 1080,
  });
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  fixture.native.exec(
    "UPDATE daily_check_in_intents SET zone = 'Previous/Zone'; UPDATE daily_check_in SET coverage_zone = 'Previous/Zone';",
  );
  jest.mocked(reminders.cancel).mockClear();
  await reconcileReminders();
  expect(reminders.cancel).toHaveBeenCalledWith(ref);
  expect(
    fixture.native
      .prepare("SELECT zone FROM daily_check_in_intents WHERE ref = ?")
      .get(ref),
  ).toEqual({ zone });
  expect(await dailyCheckInPresentation()).toMatchObject({
    state: "scheduled",
    coverageDay: "2027-01-19",
  });
});

it("F11: access loss and pauses retain the preference without scheduling", async () => {
  await selectPractice();
  jest
    .mocked(reminders.capabilities)
    .mockResolvedValue({ exactAlarms: false, notifications: "available" });
  await saveDailyCheckIn({ enabled: true, minute: 1080 });
  expect(reminders.scheduleDaily).not.toHaveBeenCalled();
  expect(await dailyCheckInPresentation()).toMatchObject({
    state: "needs_attention",
    action: "exact_settings",
  });
  jest.mocked(reminders.capabilities).mockResolvedValue({
    exactAlarms: true,
    notifications: "permission_required",
  });
  expect(await dailyCheckInPresentation()).toMatchObject({
    state: "needs_attention",
    action: "notification_settings",
  });
  await settleDailyCheckInSave(true);
  expect(reminders.requestNotifications).toHaveBeenCalledTimes(1);
  jest
    .mocked(reminders.capabilities)
    .mockResolvedValue({ exactAlarms: true, notifications: "available" });
  await reconcileReminders();
  expect(await dailyCheckInPresentation()).toMatchObject({
    state: "scheduled",
  });
  await applyM1Command({ type: "setPause", scope: "full", endsAt: null });
  expect(await dailyCheckInPresentation()).toMatchObject({ state: "paused" });
  await applyM1Command({ type: "endPause", scope: "full" });
  await applyM1Command({ type: "setPause", scope: "contact", endsAt: null });
  expect(await dailyCheckInPresentation()).toMatchObject({
    state: "scheduled",
  });
  await applyM1Command({
    type: "setPractices",
    ids: [],
    expectedActiveIds: ["decisions.01"],
    confirmed: true,
  });
  expect(await dailyCheckInPresentation()).toMatchObject({
    state: "no_practices",
    action: null,
  });
  expect(await readDailyCheckIn()).toMatchObject({ enabled: true });
});

it("F09/F11: protected taps resolve only the current eligible day and never write a journal", async () => {
  await selectPractice();
  await saveDailyCheckIn({ enabled: true, minute: 1080 });
  const ref = todayRef();
  jest.setSystemTime(trigger + 60_000);
  const resolve = () =>
    resolveReminderGroup(async () => [memberFor(ref, trigger)]);
  expect(await resolve()).toEqual([
    {
      kind: "daily_check_in",
      id: "daily-check-in",
      day: today,
      revision: 1,
      trigger,
    },
  ]);
  expect(fixture.native.prepare("SELECT count(*) n FROM notes").get()).toEqual({
    n: 0,
  });
  await applyM1Command({ type: "setPause", scope: "full", endsAt: null });
  expect(await resolve()).toEqual([]);
  await applyM1Command({ type: "endPause", scope: "full" });
  jest
    .mocked(reminders.capabilities)
    .mockResolvedValue({ exactAlarms: true, notifications: "channel_blocked" });
  expect(await resolve()).toEqual([]);
  jest
    .mocked(reminders.capabilities)
    .mockResolvedValue({ exactAlarms: true, notifications: "available" });
  await saveDailyCheckIn({ enabled: false, minute: 1080 });
  expect(await resolve()).toEqual([]);
  jest.setSystemTime(new Date(2026, 11, 22, 0));
  expect(await resolve()).toEqual([]);
  expect(fixture.native.prepare("SELECT count(*) n FROM notes").get()).toEqual({
    n: 0,
  });
});

it("F09/F11: identifies stale daily slots after midnight or disabling without classifying unknown slots", async () => {
  await selectPractice();
  await saveDailyCheckIn({ enabled: true, minute: 1080 });
  const ref = todayRef();
  const member = memberFor(ref, trigger);
  const plan = await createPlan(
    {
      title: "Fictional plan",
      day: today,
      time: 1140,
      weekdays: [],
      promise: false,
      reminderTime: 1080,
    },
    "daily-mixed",
    undefined,
    true,
  );
  jest.setSystemTime(trigger + 60_000);
  expect(await resolveReminderOpen(async () => [member])).toMatchObject({
    targets: [{ kind: "daily_check_in", day: today }],
    staleDaily: false,
  });
  // A prior or following local date can differ from the trigger's UTC date.
  const adjacentDay = new Date(trigger + 86_400_000).toISOString().slice(0, 10);
  const adjacentRef = ref.slice(0, ref.lastIndexOf("~") + 1) + adjacentDay;
  expect(
    await resolveReminderOpen(async () => [memberFor(adjacentRef, trigger)]),
  ).toEqual({ targets: [], staleDaily: true });
  const mixed = await resolveReminderOpen(async () => [
    memberFor(adjacentRef, trigger),
    memberFor(plan.ref, trigger),
  ]);
  expect(mixed).toMatchObject({
    targets: [{ kind: "plan", ref: plan.ref }],
    staleDaily: false,
  });
  jest.setSystemTime(new Date(2026, 11, 22, 0));
  expect(await resolveReminderOpen(async () => [member])).toEqual({
    targets: [],
    staleDaily: true,
  });
  await saveDailyCheckIn({ enabled: false, minute: 1080 });
  expect(await resolveReminderOpen(async () => [member])).toEqual({
    targets: [],
    staleDaily: true,
  });
  for (const members of [
    [memberFor("unrelated", trigger)],
    [{ ...member, slot: "invalid" }],
    [member, { ...member, trigger: trigger + 1 }],
    [{ ...member, trigger: Date.now() + 1 }],
    [],
  ]) {
    expect(await resolveReminderOpen(async () => members)).toEqual({
      targets: [],
      staleDaily: false,
    });
  }
  expect(fixture.native.prepare("SELECT count(*) n FROM notes").get()).toEqual({
    n: 0,
  });
});

it("D05/D06: restored choices remain dormant until reviewed and old backups still import", async () => {
  await selectPractice();
  await saveDailyCheckIn({ enabled: true, minute: 1080 });
  const snapshot = await readPortableSnapshot(fixture.db);
  const wire = encodePortableBackup(snapshot);
  const target = createTestDatabase();
  try {
    await migrateDatabase(target.db, true);
    await stagePortableBackup(target.db, decodePortableBackup(wire), {
      pauses: [],
      restDays: [],
    });
    expect(
      target.native
        .prepare("SELECT enabled, review_required FROM daily_check_in")
        .get(),
    ).toEqual({ enabled: 1, review_required: 1 });
    expect(
      target.native
        .prepare("SELECT count(*) n FROM daily_check_in_intents")
        .get(),
    ).toEqual({ n: 0 });
    jest
      .mocked(withProtectedDatabase)
      .mockImplementation((operation) => operation(target.db));
    jest.mocked(reminders.scheduleDaily).mockClear();
    await reconcileReminders();
    expect(reminders.scheduleDaily).not.toHaveBeenCalled();
    expect(await readDailyCheckIn()).toMatchObject({
      enabled: true,
      reviewed: false,
    });
    await saveDailyCheckIn({ enabled: true, minute: 1080 });
    expect(reminders.scheduleDaily).toHaveBeenCalledTimes(30);
    const legacy = JSON.parse(wire);
    delete legacy.records.daily_check_in;
    expect(
      decodePortableBackup(JSON.stringify(legacy)).records.daily_check_in,
    ).toEqual([]);
  } finally {
    target.close();
  }
});

it("D15: upgrading existing v11 storage is atomic and adds no activation", async () => {
  fixture.native
    .exec(`DROP TABLE daily_check_in_intents; DROP TABLE daily_check_in; PRAGMA user_version = 11;
    UPDATE preferences SET setup_complete = 1;`);
  fixture.failAfter("PRAGMA user_version = 12");
  await expect(migrateDatabase(fixture.db, false)).rejects.toThrow();
  expect(fixture.native.prepare("PRAGMA user_version").get()).toEqual({
    user_version: 11,
  });
  expect(
    fixture.native.prepare("SELECT setup_complete FROM preferences").get(),
  ).toEqual({ setup_complete: 1 });
  fixture.failAfter();
  await migrateDatabase(fixture.db, false);
  expect(await readDailyCheckIn()).toMatchObject({
    enabled: false,
    reviewed: true,
  });
  expect(
    fixture.native.prepare("SELECT count(*) n FROM daily_check_in").get(),
  ).toEqual({ n: 0 });
});
