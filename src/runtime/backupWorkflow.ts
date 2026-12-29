import {
  createBackupFile,
  pickBackupFile,
  readBackupFile,
  releaseBackupFile,
  writeBackupFile,
} from "../storage/backupFile";
import {
  assertStoreGeneration,
  commitReplacement,
  deleteAll,
  discardReplacement,
  getStoreGeneration,
  prepareReplacement,
  retryDeleteAll,
  withProtectedDatabase,
} from "../storage/database";
import {
  decodePortableBackup,
  encodePortableBackup,
  readDestinationSafety,
  readPortableSnapshot,
  stagePortableBackup,
} from "../storage/portableBackup";
import {
  assertUnlocked,
  beginPicker,
  getSession,
  setLockPreference,
  setUnlocked,
  trackStorageWork,
  waitForM1Ready,
  waitForUnlocked,
} from "./sessionState";

export type RestorePreview = {
  token: string;
  date: string;
  practices: number;
  plans: number;
  notes: number;
  journalDays: number;
  empty: boolean;
};
let pendingPreview: RestorePreview | null = null;
const previewListeners = new Set<() => void>();
export const getPreview = () => pendingPreview;
export const subscribePreview = (listener: () => void) => {
  previewListeners.add(listener);
  return () => {
    previewListeners.delete(listener);
  };
};
export function publishPreview(preview: RestorePreview | null) {
  pendingPreview = preview;
  previewListeners.forEach((listener) => listener());
}
async function picker(create: boolean, generation: number) {
  const finish = beginPicker();
  let handle: string | null = null;
  try {
    handle = await (create ? createBackupFile() : pickBackupFile());
    const epoch = await waitForUnlocked();
    assertUnlocked(epoch);
    assertStoreGeneration(generation);
    return { handle, epoch };
  } catch (error) {
    if (handle) releaseBackupFile(handle);
    throw error;
  } finally {
    finish();
  }
}
export async function exportBackup() {
  const generation = getStoreGeneration();
  const { handle, epoch } = await picker(true, generation);
  if (!handle) return false;
  try {
    assertUnlocked(epoch);
    assertStoreGeneration(generation);
    const snapshot = await withProtectedDatabase(readPortableSnapshot);
    const text = encodePortableBackup(snapshot);
    assertUnlocked(epoch);
    assertStoreGeneration(generation);
    await writeBackupFile(handle, text);
    return true;
  } finally {
    releaseBackupFile(handle);
  }
}
export async function stageRestore(): Promise<RestorePreview | null> {
  const generation = getStoreGeneration();
  const { handle, epoch } = await picker(false, generation);
  if (!handle) return null;
  let decoded;
  try {
    assertUnlocked(epoch);
    assertStoreGeneration(generation);
    decoded = decodePortableBackup(await readBackupFile(handle));
  } finally {
    releaseBackupFile(handle);
  }
  assertUnlocked(epoch);
  await waitForM1Ready();
  assertUnlocked(epoch);
  assertStoreGeneration(generation);
  return trackStorageWork(
    (async () => {
      let counts: Omit<RestorePreview, "token"> | undefined;
      const token = await prepareReplacement(async (candidate, current) => {
        assertUnlocked(epoch);
        const safety = await readDestinationSafety(current);
        await stagePortableBackup(candidate, decoded, safety);
        const { records } = await readPortableSnapshot(candidate);
        counts = {
          date: decoded.exportedAt,
          practices: new Set(
            records.practice_periods
              .filter((p) => p.end_ms === null)
              .map((p) => p.practice_id),
          ).size,
          plans: records.plans.length,
          notes: records.notes.filter((n) => n.kind === "ordinary").length,
          journalDays: new Set(
            records.notes.filter((n) => n.kind === "journal").map((n) => n.day),
          ).size,
          empty: Object.entries(decoded.records).every(
            ([name, rows]) => name === "preferences" || rows.length === 0,
          ),
        };
      });
      if (!counts) {
        await discardReplacement(token);
        throw new Error("Preview unavailable");
      }
      try {
        assertUnlocked(epoch);
      } catch {
        await discardReplacement(token);
        throw new Error("Session changed");
      }
      return { token, ...counts };
    })(),
  );
}
export async function confirmRestore(token: string) {
  const epoch = getSession().epoch;
  assertUnlocked(epoch);
  await trackStorageWork(commitReplacement(token));
}
export async function cancelRestore(token: string) {
  await trackStorageWork(discardReplacement(token));
}
export async function confirmDelete(retry = false) {
  const epoch = getSession().epoch;
  assertUnlocked(epoch);
  await trackStorageWork(retry ? retryDeleteAll() : deleteAll());
  setLockPreference(false);
  if (getSession().foreground && !getSession().unlocked) {
    setUnlocked(true);
  }
}
