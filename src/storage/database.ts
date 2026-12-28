import * as SQLite from "expo-sqlite";
import * as SecureStore from "expo-secure-store";
import * as Crypto from "expo-crypto";
import { File } from "expo-file-system";
import { storageAction } from "./storageState";

const DATABASE = "foundation.db";
const KEY = "foundation.database.key";
const MARKER = "foundation.database.state";
let opening: Promise<SQLite.SQLiteDatabase> | undefined;
let pending: Promise<unknown> = Promise.resolve();

async function requireCipher(db: SQLite.SQLiteDatabase): Promise<void> {
  const cipher = await db.getFirstAsync<{ cipher_version: string }>(
    "PRAGMA cipher_version",
  );
  if (!cipher?.cipher_version) throw new Error("SQLCipher unavailable");
}

async function checkCipherBeforeCreation(): Promise<void> {
  const probe = await SQLite.openDatabaseAsync(":memory:", {
    useNewConnection: true,
  });
  try {
    await requireCipher(probe);
  } finally {
    await probe.closeAsync();
  }
}

async function connect(
  key: string,
  initialize: boolean,
): Promise<SQLite.SQLiteDatabase> {
  const db = await SQLite.openDatabaseAsync(DATABASE);
  try {
    await requireCipher(db);
    // Only validated, locally generated hex can enter this PRAGMA.
    await db.execAsync(`PRAGMA key = "x'${key}'";`);
    await db.getFirstAsync("SELECT count(*) FROM sqlite_master");
    await db.execAsync("PRAGMA foreign_keys = ON");
    const foreignKeys = await db.getFirstAsync<{ foreign_keys: number }>(
      "PRAGMA foreign_keys",
    );
    if (foreignKeys?.foreign_keys !== 1)
      throw new Error("Foreign keys unavailable");
    const version = await db.getFirstAsync<{ user_version: number }>(
      "PRAGMA user_version",
    );
    if (initialize && version?.user_version === 0) {
      await db.withTransactionAsync(async () => {
        await db.execAsync(
          "CREATE TABLE fixture (id INTEGER PRIMARY KEY CHECK (id = 1), body TEXT NOT NULL)",
        );
        await db.execAsync("PRAGMA user_version = 1");
      });
    } else if (version?.user_version !== 1) {
      throw new Error("Storage recovery required");
    }
    await db.getFirstAsync("SELECT count(*) FROM fixture");
    return db;
  } catch (error) {
    await db.closeAsync();
    throw error;
  }
}

async function openProtectedDatabase(): Promise<SQLite.SQLiteDatabase> {
  const marker = await SecureStore.getItemAsync(MARKER);
  let key = await SecureStore.getItemAsync(KEY);
  const baseExists = new File(SQLite.defaultDatabaseDirectory, DATABASE).exists;
  const sidecarExists = ["-wal", "-shm", "-journal"].some(
    (suffix) =>
      new File(SQLite.defaultDatabaseDirectory, DATABASE + suffix).exists,
  );
  const action = storageAction(marker, key, baseExists, sidecarExists);
  if (action === "create") {
    await checkCipherBeforeCreation();
    await SecureStore.setItemAsync(MARKER, "creating");
    const bytes = await Crypto.getRandomBytesAsync(32);
    key = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join(
      "",
    );
    await SecureStore.setItemAsync(KEY, key);
  } else if (action !== "open") {
    throw new Error("Storage recovery required");
  }
  if (!key || !/^[0-9a-f]{64}$/.test(key))
    throw new Error("Storage recovery required");
  if (action === "open") return connect(key, false);
  const initial = await connect(key, true);
  await initial.closeAsync();
  // Verify a fresh connection can decrypt the created schema before marking ready.
  const reopened = await connect(key, false);
  try {
    await SecureStore.setItemAsync(MARKER, "ready");
    return reopened;
  } catch (error) {
    await reopened.closeAsync();
    throw error;
  }
}

function getDatabase(): Promise<SQLite.SQLiteDatabase> {
  if (!opening) {
    opening = openProtectedDatabase().catch((error) => {
      opening = undefined;
      throw error;
    });
  }
  return opening;
}

function enqueue<T>(
  operation: (db: SQLite.SQLiteDatabase) => Promise<T>,
): Promise<T> {
  const result = pending.then(async () => operation(await getDatabase()));
  pending = result.catch(() => undefined);
  return result;
}

export function saveFixture(): Promise<void> {
  return enqueue(async (db) => {
    await db.runAsync(
      "INSERT OR REPLACE INTO fixture (id, body) VALUES (?, ?)",
      1,
      "Fictional journal entry",
    );
  });
}

export function readFixture(): Promise<string | null> {
  return enqueue(async (db) => {
    const row = await db.getFirstAsync<{ body: string }>(
      "SELECT body FROM fixture WHERE id = ?",
      1,
    );
    return row?.body ?? null;
  });
}
