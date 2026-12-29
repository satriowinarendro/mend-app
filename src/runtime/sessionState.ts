import { AppState } from "react-native";

type Session = {
  foreground: boolean;
  unlocked: boolean;
  epoch: number;
  picker: boolean;
  lock: boolean | null;
};
let session: Session = {
  foreground: AppState.currentState === "active",
  unlocked: false,
  epoch: 0,
  picker: false,
  lock: null,
};
const listeners = new Set<() => void>();
let m1Ready = false;
const storageWork = new Set<Promise<unknown>>();
export function trackStorageWork<T>(work: Promise<T>): Promise<T> {
  storageWork.add(work);
  void work.then(
    () => storageWork.delete(work),
    () => storageWork.delete(work),
  );
  return work;
}
export async function waitForStorageWork() {
  while (storageWork.size) await Promise.allSettled([...storageWork]);
}
export function setM1Ready(ready: boolean) {
  m1Ready = ready;
  listeners.forEach((listener) => listener());
}
export function waitForM1Ready(): Promise<void> {
  if (m1Ready) return Promise.resolve();
  return new Promise((resolve) => {
    const unsubscribe = subscribeSession(() => {
      if (m1Ready) {
        unsubscribe();
        resolve();
      }
    });
  });
}
export const subscribeSession = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};
export const getSession = () => session;
function publish(next: Session) {
  session = next;
  listeners.forEach((listener) => listener());
}
export function setForeground(foreground: boolean, lock: boolean) {
  if (session.foreground === foreground) return;
  publish({
    ...session,
    foreground,
    unlocked: foreground ? session.unlocked : !lock && session.unlocked,
    epoch: foreground ? session.epoch : session.epoch + 1,
  });
}
export function setUnlocked(unlocked: boolean) {
  publish({ ...session, unlocked, epoch: session.epoch + 1 });
}
export function setLockPreference(lock: boolean) {
  publish({ ...session, lock });
}
export function beginPicker() {
  assertUnlocked(session.epoch);
  if (session.picker) throw new Error("Picker already open");
  publish({ ...session, picker: true });
  return () => publish({ ...session, picker: false });
}
export function assertUnlocked(epoch: number) {
  if (!session.foreground || !session.unlocked || session.epoch !== epoch)
    throw new Error("Session changed");
}
export function waitForUnlocked(): Promise<number> {
  if (session.foreground && session.unlocked)
    return Promise.resolve(session.epoch);
  return new Promise((resolve) => {
    const unsubscribe = subscribeSession(() => {
      if (session.foreground && session.unlocked) {
        unsubscribe();
        resolve(session.epoch);
      }
    });
  });
}
