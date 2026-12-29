import { setLockPreference } from "../../src/runtime/sessionState";
setLockPreference(false);
export async function changeAppLock(enabled) {
  setLockPreference(enabled);
  return true;
}
