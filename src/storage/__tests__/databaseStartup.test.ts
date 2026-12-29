const mockFiles = new Set<string>();
const mockKeys = new Map<string, string>();
let mockMarker: string | null = null;
let mockReset = true;
let mockCipher = true;
let mockBadFile = "";
let mockFailPhase = "";
let mockFailBeforePhase = "";
let mockId = 0;
const mockOpened: string[] = [];
const mockEvents: string[] = [];
jest.mock("expo-file-system", () => ({
  File: jest.fn((_dir: string, name: string) => ({
    get exists() {
      return mockFiles.has(name);
    },
    delete() {
      mockFiles.delete(name);
      mockEvents.push("remove:" + name);
    },
  })),
}));
jest.mock("expo-sqlite", () => ({
  defaultDatabaseDirectory: "/synthetic",
  openDatabaseAsync: jest.fn(async (name: string) => {
    mockOpened.push(name);
    if (name !== ":memory:") mockFiles.add(name);
    return {
      getFirstAsync: async (sql: string) => {
        if (sql === "PRAGMA cipher_version")
          return mockCipher ? { cipher_version: "test" } : null;
        if (sql === "PRAGMA foreign_keys") return { foreign_keys: 1 };
        if (sql === "PRAGMA integrity_check")
          return { integrity_check: name === mockBadFile ? "bad" : "ok" };
        return { count: 0 };
      },
      getAllAsync: async () => [],
      execAsync: async () => {},
      closeAsync: async () => {
        mockEvents.push("close:" + name);
      },
      runAsync: async () => ({ changes: 1 }),
    };
  }),
}));
jest.mock("expo-secure-store", () => ({
  getItemAsync: jest.fn(async (key: string) => mockKeys.get(key) ?? null),
  setItemAsync: jest.fn(async (key: string, value: string) => {
    mockKeys.set(key, value);
  }),
  deleteItemAsync: jest.fn(async (key: string) => {
    mockKeys.delete(key);
  }),
}));
jest.mock("expo-crypto", () => ({
  randomUUID: () =>
    "00000000-0000-4000-8000-" + (++mockId).toString().padStart(12, "0"),
  getRandomBytesAsync: async () => new Uint8Array(32).fill(0xaa),
}));
jest.mock("../migrations", () => ({ migrateDatabase: async () => {} }));
jest.mock("../backupFile", () => ({
  storageNative: () => ({
    storageRecords: async () =>
      [
        "foundation.database.state",
        "foundation.database.key",
        "mend.database.key.a",
        "mend.database.key.b",
      ].map((k) => mockKeys.has(k)),
    readMarker: async () => mockMarker,
    writeMarker: async (value: string) => {
      const phase = JSON.parse(value).phase;
      if (phase === mockFailBeforePhase)
        throw new Error("Interrupted before write");
      mockMarker = value;
      mockEvents.push("marker:" + phase);
      if (phase === mockFailPhase) throw new Error("Interrupted");
    },
    clearMarker: async () => {
      mockMarker = null;
      mockEvents.push("clear");
    },
    resetDelivery: async () => {
      mockEvents.push("reset");
      return mockReset;
    },
    clearAppLockMarker: async () => {
      mockEvents.push("unlock");
    },
  }),
}));
function fresh(): typeof import("../database") {
  jest.resetModules();
  return jest.requireActual<typeof import("../database")>("../database");
}
beforeEach(() => {
  mockFiles.clear();
  mockKeys.clear();
  mockOpened.length = 0;
  mockEvents.length = 0;
  mockMarker = null;
  mockReset = true;
  mockCipher = true;
  mockBadFile = "";
  mockFailPhase = "";
  mockFailBeforePhase = "";
  mockId = 0;
});
it("probes SQLCipher before allocating a key or database", async () => {
  mockCipher = false;
  await expect(fresh().initializeProtectedDatabase()).rejects.toThrow();
  expect(mockOpened).toEqual([":memory:"]);
  expect(mockKeys.size).toBe(0);
  expect(mockMarker).toBeNull();
});
it("creates and reopens a fresh encrypted store before marking it active", async () => {
  await fresh().initializeProtectedDatabase();
  expect(mockOpened).toEqual([
    ":memory:",
    "mend-store-a.db",
    "mend-store-a.db",
  ]);
  expect(JSON.parse(mockMarker!).phase).toBe("active");
  expect(mockEvents.indexOf("reset")).toBeLessThan(
    mockEvents.indexOf("marker:active"),
  );
});
it("never guesses when files or aliases exist without a marker", async () => {
  mockFiles.add("mend-store-b.db-wal");
  await expect(fresh().initializeProtectedDatabase()).rejects.toThrow();
  expect(mockOpened).toEqual([]);
  expect(mockKeys.size).toBe(0);
  expect(mockFiles.has("mend-store-b.db-wal")).toBe(true);
});
it("adopts only a verified legacy store", async () => {
  mockFiles.add("foundation.db");
  mockKeys.set("foundation.database.state", "ready");
  mockKeys.set("foundation.database.key", "a".repeat(64));
  await fresh().initializeProtectedDatabase();
  expect(JSON.parse(mockMarker!).active.slot).toBe("legacy");
  expect(mockOpened).toEqual(["foundation.db"]);
});
it("keeps the original store and key until replacement verifies", async () => {
  const db = fresh();
  await db.initializeProtectedDatabase();
  const token = await db.prepareReplacement(async () => {});
  expect(JSON.parse(mockMarker!).phase).toBe("preview");
  expect(mockKeys.has("mend.database.key.a")).toBe(true);
  await expect(db.withProtectedDatabase(async () => {})).rejects.toThrow();
  await db.commitReplacement(token);
  expect(JSON.parse(mockMarker!).active.slot).toBe("b");
  expect(mockKeys.has("mend.database.key.a")).toBe(false);
  expect(mockEvents.indexOf("marker:cleanup")).toBeLessThan(
    mockEvents.indexOf("remove:mend-store-a.db"),
  );
});
it("resumes an unanswered preview with the original store", async () => {
  const db = fresh();
  await db.initializeProtectedDatabase();
  await db.prepareReplacement(async () => {});
  const restarted = fresh();
  await restarted.initializeProtectedDatabase();
  expect(JSON.parse(mockMarker!).active.slot).toBe("a");
  expect(mockFiles.has("mend-store-b.db")).toBe(false);
  expect(mockKeys.has("mend.database.key.b")).toBe(false);
});
it("offers rollback only after verifying the original store", async () => {
  const db = fresh();
  await db.initializeProtectedDatabase();
  const token = await db.prepareReplacement(async () => {});
  mockBadFile = "mend-store-b.db";
  await expect(db.commitReplacement(token)).rejects.toThrow();
  expect(db.canRecoverPreviousStore()).toBe(true);
  await db.recoverPreviousStore();
  expect(JSON.parse(mockMarker!).active.slot).toBe("a");
  expect(mockEvents.indexOf("marker:cleanup")).toBeLessThan(
    mockEvents.indexOf("remove:mend-store-b.db"),
  );
});
it("does not offer rollback when both stores fail verification", async () => {
  const db = fresh();
  await db.initializeProtectedDatabase();
  const token = await db.prepareReplacement(async () => {});
  mockKeys.delete("mend.database.key.a");
  mockBadFile = "mend-store-b.db";
  await expect(db.commitReplacement(token)).rejects.toThrow();
  expect(db.canRecoverPreviousStore()).toBe(false);
});
it("resumes a durable deletion before opening any store", async () => {
  const db = fresh();
  await db.initializeProtectedDatabase();
  mockReset = false;
  await expect(db.deleteAll()).rejects.toThrow();
  expect(JSON.parse(mockMarker!).phase).toBe("deleting");
  mockReset = true;
  mockOpened.length = 0;
  await fresh().resumeInterruptedDeletion();
  expect(mockOpened).toEqual([]);
  expect(mockMarker).toBeNull();
  expect(mockKeys.size).toBe(0);
  expect(mockFiles.size).toBe(0);
  expect(mockEvents.indexOf("marker:deleting")).toBeLessThan(
    mockEvents.indexOf("remove:mend-store-a.db"),
  );
});
it("does not open active data in the pre-lock deletion hook", async () => {
  const db = fresh();
  await db.initializeProtectedDatabase();
  mockOpened.length = 0;
  await fresh().resumeInterruptedDeletion();
  expect(mockOpened).toEqual([]);
  expect(JSON.parse(mockMarker!).phase).toBe("active");
});
it("retains recovery state when a durable phase write reports failure", async () => {
  const db = fresh();
  await db.initializeProtectedDatabase();
  const token = await db.prepareReplacement(async () => {});
  mockFailPhase = "committing";
  await expect(db.commitReplacement(token)).rejects.toThrow();
  await expect(db.initializeProtectedDatabase()).rejects.toThrow();
  await expect(db.withProtectedDatabase(async () => {})).rejects.toThrow();
  mockFailPhase = "";
  await db.retryStorageRecovery();
  expect(JSON.parse(mockMarker!).active.slot).toBe("b");
});

it("retries a confirmed deletion when its marker write failed before persistence", async () => {
  const db = fresh();
  await db.initializeProtectedDatabase();
  mockFailBeforePhase = "deleting";
  await expect(db.deleteAll()).rejects.toThrow();
  expect(JSON.parse(mockMarker!).phase).toBe("active");
  expect(mockFiles.has("mend-store-a.db")).toBe(true);
  mockFailBeforePhase = "";
  await db.retryDeleteAll();
  expect(mockMarker).toBeNull();
  expect(mockFiles.size).toBe(0);
  expect(mockKeys.size).toBe(0);
});

it("retries persisted deletion without reopening the store", async () => {
  const db = fresh();
  await db.initializeProtectedDatabase();
  mockReset = false;
  await expect(db.deleteAll()).rejects.toThrow();
  mockReset = true;
  mockOpened.length = 0;
  await db.retryDeleteAll();
  expect(mockOpened).toEqual([]);
  expect(mockMarker).toBeNull();
});
