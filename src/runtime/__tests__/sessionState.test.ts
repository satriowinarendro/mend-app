import {
  assertUnlocked,
  beginPicker,
  getSession,
  setForeground,
  setLockPreference,
  setUnlocked,
  waitForUnlocked,
  trackStorageWork,
  waitForStorageWork,
} from "../sessionState";

beforeEach(() => {
  setForeground(true, false);
  setLockPreference(false);
  setUnlocked(true);
});
test("background invalidates a file operation even when app lock is off", async () => {
  const epoch = getSession().epoch;
  const finish = beginPicker();
  setForeground(false, false);
  expect(() => assertUnlocked(epoch)).toThrow();
  const resumed = waitForUnlocked();
  setForeground(true, false);
  const fresh = await resumed;
  expect(fresh).not.toBe(epoch);
  expect(() => assertUnlocked(fresh)).not.toThrow();
  finish();
});
test("locked sessions wait for fresh authentication", async () => {
  const epoch = getSession().epoch;
  setForeground(false, true);
  setForeground(true, true);
  expect(() => assertUnlocked(epoch)).toThrow();
  const resumed = waitForUnlocked();
  setUnlocked(true);
  expect(await resumed).toBe(getSession().epoch);
});
test("provider initialization waits for pending storage cleanup", async () => {
  let finish!: () => void;
  const pending = new Promise<void>((resolve) => {
    finish = resolve;
  });
  trackStorageWork(pending);
  const ready = waitForStorageWork();
  finish();
  await ready;
});
