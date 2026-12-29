import { requireNativeModule } from "expo-modules-core";
interface StorageNative {
  pick(create: boolean): Promise<string | null>;
  read(handle: string): Promise<string>;
  write(handle: string, value: string): Promise<void>;
  release(handle: string): void;
  storageRecords(): Promise<boolean[]>;
  readMarker(): Promise<string | null>;
  writeMarker(value: string): Promise<void>;
  clearMarker(): Promise<void>;
  resetDelivery(): Promise<boolean>;
  hasAppLockMarker(): Promise<boolean>;
  setAppLockMarker(): Promise<void>;
  clearAppLockMarker(): Promise<void>;
}
export function storageNative(): StorageNative {
  return requireNativeModule<StorageNative>("MendStorage");
}
export const pickBackupFile = (): Promise<string | null> =>
  storageNative().pick(false);
export const createBackupFile = (): Promise<string | null> =>
  storageNative().pick(true);
export const readBackupFile = (handle: string): Promise<string> =>
  storageNative().read(handle);
export const writeBackupFile = (handle: string, text: string): Promise<void> =>
  storageNative().write(handle, text);
export const releaseBackupFile = (handle: string): void =>
  storageNative().release(handle);
