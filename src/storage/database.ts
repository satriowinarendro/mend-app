import * as SQLite from "expo-sqlite";
import * as SecureStore from "expo-secure-store";
import * as Crypto from "expo-crypto";
import { File } from "expo-file-system";
import { migrateDatabase } from "./migrations";
import { databaseFileDirectoryUri } from "./databasePath";
import { storageNative } from "./backupFile";
import {
  parseLifecycleMarker,
  type LifecycleMarker,
  type StoreRef,
  type StoreSlot,
} from "./lifecycleMarker";

const names: Record<StoreSlot, string> = {
  legacy: "foundation.db",
  a: "mend-store-a.db",
  b: "mend-store-b.db",
};
const keys: Record<StoreSlot, string> = {
  legacy: "foundation.database.key",
  a: "mend.database.key.a",
  b: "mend.database.key.b",
};
const legacyState = "foundation.database.state";
const slots: StoreSlot[] = ["legacy", "a", "b"];
const suffixes = ["", "-wal", "-shm", "-journal"];
type Database = SQLite.SQLiteDatabase;
let queue: Promise<unknown> = Promise.resolve();
let current: Database | null = null;
let currentRef: StoreRef | null = null;
let generation = 0;
let frozen = false;
let recoverable = false;
let deletionTarget: StoreRef | null = null;
let preview: { token: string; ref: StoreRef; generation: number } | null = null;
const handles = new Set<Database>();
const failure = (): Error => new Error("Storage recovery required");
function enqueue<T>(operation: () => Promise<T>): Promise<T> {
  const result = queue.then(operation);
  queue = result.catch(() => undefined);
  return result;
}
function file(slot: StoreSlot, suffix = ""): File {
  return new File(
    databaseFileDirectoryUri(SQLite.defaultDatabaseDirectory),
    names[slot] + suffix,
  );
}
function exists(slot: StoreSlot): boolean {
  return suffixes.some((s) => file(slot, s).exists);
}
async function inventory(): Promise<Record<StoreSlot, boolean>> {
  const records = await storageNative().storageRecords();
  if (records.length !== 4) throw failure();
  return {
    legacy: records[0] || records[1] || exists("legacy"),
    a: records[2] || exists("a"),
    b: records[3] || exists("b"),
  };
}
async function assertInventory(allowed: StoreSlot[]): Promise<void> {
  const inv = await inventory();
  if (slots.some((s) => inv[s] && !allowed.includes(s))) throw failure();
}
async function marker(): Promise<LifecycleMarker | null> {
  const raw = await storageNative().readMarker();
  return raw === null ? null : parseLifecycleMarker(raw);
}
async function write(m: LifecycleMarker): Promise<void> {
  const value = JSON.stringify(m);
  parseLifecycleMarker(value);
  await storageNative().writeMarker(value);
}
async function close(db: Database): Promise<void> {
  await db.closeAsync();
  handles.delete(db);
  if (current === db) {
    current = null;
    currentRef = null;
  }
}
async function closeAll(): Promise<void> {
  for (const db of Array.from(handles)) await close(db);
}
async function cipher(db: Database): Promise<void> {
  const row = await db.getFirstAsync<{ cipher_version: string }>(
    "PRAGMA cipher_version",
  );
  if (!row?.cipher_version) throw failure();
}
async function checkCipher(): Promise<void> {
  const db = await SQLite.openDatabaseAsync(":memory:", {
    useNewConnection: true,
  });
  handles.add(db);
  try {
    await cipher(db);
  } finally {
    await close(db);
  }
}
async function verify(db: Database): Promise<void> {
  const integrity = await db.getFirstAsync<{ integrity_check: string }>(
    "PRAGMA integrity_check",
  );
  const foreign = await db.getAllAsync("PRAGMA foreign_key_check");
  if (integrity?.integrity_check !== "ok" || foreign.length) throw failure();
}
async function connect(ref: StoreRef, initialize = false): Promise<Database> {
  const key = await SecureStore.getItemAsync(keys[ref.slot]);
  if (!key || !/^[0-9a-f]{64}$/.test(key)) throw failure();
  if (
    ref.slot === "legacy" &&
    (await SecureStore.getItemAsync(legacyState)) !== "ready"
  )
    throw failure();
  if (!initialize && !file(ref.slot).exists) throw failure();
  const db = await SQLite.openDatabaseAsync(names[ref.slot], {
    useNewConnection: true,
  });
  handles.add(db);
  try {
    await cipher(db);
    await db.execAsync(`PRAGMA key = "x'${key}'";`);
    await db.getFirstAsync("SELECT count(*) FROM sqlite_master");
    await db.execAsync("PRAGMA foreign_keys = ON");
    const fk = await db.getFirstAsync<{ foreign_keys: number }>(
      "PRAGMA foreign_keys",
    );
    if (fk?.foreign_keys !== 1) throw failure();
    await migrateDatabase(db, initialize);
    await db.getFirstAsync("SELECT count(*) FROM fixture");
    await verify(db);
    return db;
  } catch (e) {
    await close(db);
    throw e;
  }
}
async function provision(ref: StoreRef): Promise<Database> {
  const bytes = await Crypto.getRandomBytesAsync(32);
  const key = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join(
    "",
  );
  await SecureStore.setItemAsync(keys[ref.slot], key);
  return connect(ref, true);
}
async function removeSlot(slot: StoreSlot): Promise<void> {
  for (const suffix of suffixes) {
    const f = file(slot, suffix);
    if (f.exists) f.delete();
  }
  await SecureStore.deleteItemAsync(keys[slot]);
  if (slot === "legacy") await SecureStore.deleteItemAsync(legacyState);
  if ((await inventory())[slot]) throw failure();
}
async function resetDelivery(): Promise<void> {
  if (!(await storageNative().resetDelivery())) throw failure();
}
async function finishCleanup(m: LifecycleMarker): Promise<void> {
  if (m.phase !== "cleanup" || !m.active || !m.candidate) throw failure();
  await assertInventory([m.active.slot, m.candidate.slot]);
  const verified = await connect(m.active);
  await close(verified);
  await resetDelivery();
  await removeSlot(m.candidate.slot);
  await write({ phase: "active", active: m.active, candidate: null });
}
async function finishDeletion(m: LifecycleMarker): Promise<void> {
  if (m.phase !== "deleting") throw failure();
  await resetDelivery();
  await closeAll();
  for (const slot of slots) await removeSlot(slot);
  await storageNative().clearAppLockMarker();
  await assertInventory([]);
  await storageNative().clearMarker();
  current = null;
  currentRef = null;
  preview = null;
}
async function abortPreparation(m: LifecycleMarker): Promise<void> {
  if ((m.phase !== "preparing" && m.phase !== "preview") || !m.candidate)
    throw failure();
  await assertInventory([
    ...(m.active ? [m.active.slot] : []),
    m.candidate.slot,
  ]);
  if (m.active) {
    const db = await connect(m.active);
    await close(db);
  }
  await removeSlot(m.candidate.slot);
  if (m.active)
    await write({ phase: "active", active: m.active, candidate: null });
  else await storageNative().clearMarker();
}
async function openInQueue(): Promise<Database> {
  if (current) return current;
  recoverable = false;
  let m = await marker();
  if (!m) {
    const inv = await inventory();
    if (inv.a || inv.b) throw failure();
    if (inv.legacy) {
      const ref: StoreRef = { slot: "legacy", id: Crypto.randomUUID() };
      const db = await connect(ref);
      try {
        await resetDelivery();
        await write({ phase: "active", active: ref, candidate: null });
      } catch (e) {
        await close(db);
        throw e;
      }
      current = db;
      currentRef = ref;
      return db;
    }
    const ref: StoreRef = { slot: "a", id: Crypto.randomUUID() };
    await checkCipher();
    await write({ phase: "preparing", active: null, candidate: ref });
    const initial = await provision(ref);
    await close(initial);
    const db = await connect(ref);
    try {
      await resetDelivery();
      await write({ phase: "active", active: ref, candidate: null });
    } catch (e) {
      await close(db);
      throw e;
    }
    current = db;
    currentRef = ref;
    return db;
  }
  if (m.phase === "deleting") {
    await finishDeletion(m);
    return openInQueue();
  }
  if (m.phase === "preparing" || m.phase === "preview") {
    await abortPreparation(m);
    return openInQueue();
  }
  if (m.phase === "cleanup") {
    await finishCleanup(m);
    return openInQueue();
  }
  if (m.phase === "committing" || m.phase === "verifying") {
    if (!m.active || !m.candidate) throw failure();
    await assertInventory([m.active.slot, m.candidate.slot]);
    try {
      const db = await connect(m.candidate);
      await close(db);
    } catch {
      try {
        const db = await connect(m.active);
        await close(db);
        recoverable = true;
      } catch {
        /* retry only */
      }
      throw failure();
    }
    m = { phase: "cleanup", active: m.candidate, candidate: m.active };
    await write(m);
    await finishCleanup(m);
    return openInQueue();
  }
  if (m.phase !== "active" || !m.active) throw failure();
  await assertInventory([m.active.slot]);
  const db = await connect(m.active);
  current = db;
  currentRef = m.active;
  return db;
}
export function isStoreFrozen(): boolean {
  return frozen;
}
export function getStoreGeneration(): number {
  return generation;
}
export function assertStoreGeneration(expected: number): void {
  if (expected !== generation || frozen) throw failure();
}
export function initializeProtectedDatabase(): Promise<void> {
  if (frozen) return Promise.reject(failure());
  return enqueue(async () => {
    await openInQueue();
  });
}
export function withProtectedDatabase<T>(
  operation: (db: Database) => Promise<T>,
): Promise<T> {
  if (frozen) return Promise.reject(failure());
  const expected = generation;
  return enqueue(async () => {
    if (generation !== expected) throw failure();
    return operation(await openInQueue());
  });
}
export function prepareReplacement(
  stage: (candidate: Database, current: Database) => Promise<void>,
): Promise<string> {
  if (frozen) return Promise.reject(failure());
  frozen = true;
  return enqueue(async () => {
    let m: LifecycleMarker | null = null;
    try {
      const db = await openInQueue();
      if (!currentRef) throw failure();
      const active = currentRef;
      const ref: StoreRef = {
        slot: active.slot === "a" ? "b" : "a",
        id: Crypto.randomUUID(),
      };
      await assertInventory([active.slot]);
      await checkCipher();
      m = { phase: "preparing", active, candidate: ref };
      await write(m);
      const candidate = await provision(ref);
      try {
        await stage(candidate, db);
        await verify(candidate);
      } finally {
        await close(candidate);
      }
      const reopened = await connect(ref);
      await close(reopened);
      await write({ phase: "preview", active, candidate: ref });
      const token = Crypto.randomUUID();
      preview = { token, ref, generation };
      return token;
    } catch (e) {
      try {
        await closeAllExceptCurrent();
        if (m) {
          const durable = await marker();
          if (durable?.phase === "preparing" || durable?.phase === "preview") {
            if (
              durable.candidate?.id !== m.candidate?.id ||
              durable.active?.id !== m.active?.id
            )
              throw failure();
            await abortPreparation(durable);
          } else if (
            durable?.phase !== "active" ||
            durable.active?.id !== m.active?.id
          )
            throw failure();
        }
        frozen = false;
      } catch {
        /* retain durable recovery gate */
      }
      throw e;
    }
  });
}
async function closeAllExceptCurrent(): Promise<void> {
  for (const db of Array.from(handles)) if (db !== current) await close(db);
}
export function discardReplacement(token: string): Promise<void> {
  return enqueue(async () => {
    if (!preview || preview.token !== token) throw failure();
    const m = await marker();
    if (!m || m.phase !== "preview" || m.candidate?.id !== preview.ref.id)
      throw failure();
    await abortPreparation(m);
    preview = null;
    frozen = false;
  });
}
export function commitReplacement(token: string): Promise<void> {
  return enqueue(async () => {
    if (
      !frozen ||
      !preview ||
      preview.token !== token ||
      preview.generation !== generation
    )
      throw failure();
    const m = await marker();
    if (
      !m ||
      m.phase !== "preview" ||
      !m.active ||
      !m.candidate ||
      m.candidate.id !== preview.ref.id
    )
      throw failure();
    preview = null;
    generation++;
    await write({ ...m, phase: "committing" });
    await resetDelivery();
    await closeAll();
    await write({ ...m, phase: "verifying" });
    try {
      const db = await connect(m.candidate);
      await close(db);
    } catch (e) {
      recoverable = false;
      try {
        const db = await connect(m.active);
        await close(db);
        recoverable = true;
      } catch {
        /* retry only */
      }
      throw e;
    }
    const cleanup: LifecycleMarker = {
      phase: "cleanup",
      active: m.candidate,
      candidate: m.active,
    };
    await write(cleanup);
    await finishCleanup(cleanup);
    await openInQueue();
    frozen = false;
    recoverable = false;
  });
}
export function canRecoverPreviousStore(): boolean {
  return recoverable;
}
export function recoverPreviousStore(): Promise<void> {
  return enqueue(async () => {
    const m = await marker();
    if (
      !recoverable ||
      !m ||
      (m.phase !== "committing" && m.phase !== "verifying") ||
      !m.active ||
      !m.candidate
    )
      throw failure();
    const db = await connect(m.active);
    await close(db);
    const cleanup: LifecycleMarker = {
      phase: "cleanup",
      active: m.active,
      candidate: m.candidate,
    };
    await write(cleanup);
    recoverable = false;
    await finishCleanup(cleanup);
    await openInQueue();
    generation++;
    frozen = false;
  });
}
export function retryStorageRecovery(): Promise<void> {
  frozen = true;
  return enqueue(async () => {
    generation++;
    preview = null;
    recoverable = false;
    await closeAll();
    await openInQueue();
    frozen = false;
  });
}
export function resumeInterruptedDeletion(): Promise<void> {
  return enqueue(async () => {
    const m = await marker();
    if (m?.phase === "deleting") {
      generation++;
      await finishDeletion(m);
    }
  });
}
export function deleteAll(): Promise<void> {
  if (frozen) return Promise.reject(failure());
  frozen = true;
  generation++; // Reject accepted work that has not started.
  return enqueue(async () => {
    await openInQueue();
    if (!currentRef) throw failure();
    deletionTarget = currentRef;
    const deletion: LifecycleMarker = {
      phase: "deleting",
      active: currentRef,
      candidate: null,
    };
    await write(deletion);
    await finishDeletion(deletion);
    deletionTarget = null;
    frozen = false;
  });
}

/** Retry an already confirmed deletion without opening access between attempts. */
export function retryDeleteAll(): Promise<void> {
  frozen = true;
  generation++;
  return enqueue(async () => {
    const m = await marker();
    if (m?.phase === "deleting") {
      await finishDeletion(m);
    } else if (
      m?.phase === "active" &&
      m.active &&
      deletionTarget &&
      m.active.id === deletionTarget.id &&
      m.active.slot === deletionTarget.slot
    ) {
      await closeAll();
      await assertInventory([m.active.slot]);
      const verified = await connect(m.active);
      await close(verified);
      const deletion: LifecycleMarker = {
        phase: "deleting",
        active: m.active,
        candidate: null,
      };
      await write(deletion);
      await finishDeletion(deletion);
    } else if (m === null && deletionTarget) {
      await assertInventory([]);
      if (await storageNative().hasAppLockMarker()) throw failure();
    } else throw failure();
    deletionTarget = null;
    frozen = false;
  });
}
export function saveFixture(): Promise<void> {
  return withProtectedDatabase(async (db) => {
    await db.runAsync(
      "INSERT OR REPLACE INTO fixture (id, body) VALUES (?, ?)",
      1,
      "Fictional journal entry",
    );
  });
}
export function readFixture(): Promise<string | null> {
  return withProtectedDatabase(
    async (db) =>
      (
        await db.getFirstAsync<{ body: string }>(
          "SELECT body FROM fixture WHERE id = ?",
          1,
        )
      )?.body ?? null,
  );
}
