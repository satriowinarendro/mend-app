import { databaseFileDirectoryUri } from "../databasePath";

const mockFiles = new Set<string>();

jest.mock("expo-file-system", () => ({
  File: jest.fn((directory: string, name: string) => {
    // Match Android FileSystem's requirement for a file URI.
    if (!directory.startsWith("file:///")) throw new Error("Invalid file URI");
    return { exists: mockFiles.has(name) };
  }),
}));
jest.mock("expo-sqlite", () => ({
  defaultDatabaseDirectory: "/synthetic/a b#%",
  openDatabaseAsync: jest.fn(),
}));
jest.mock("expo-secure-store", () => ({
  getItemAsync: jest.fn(),
  setItemAsync: jest.fn(),
}));
jest.mock("expo-crypto", () => ({ getRandomBytesAsync: jest.fn() }));
jest.mock("../migrations", () => ({ migrateDatabase: jest.fn() }));

const KEY = "foundation.database.key";
const MARKER = "foundation.database.state";
const syntheticKey = "a".repeat(64);

function startup(state: Record<string, string> = {}, files: string[] = []) {
  jest.resetModules();
  mockFiles.clear();
  files.forEach((file) => mockFiles.add(file));
  const sqlite = jest.requireMock<typeof import("expo-sqlite")>("expo-sqlite");
  const secure =
    jest.requireMock<typeof import("expo-secure-store")>("expo-secure-store");
  const crypto = jest.requireMock<typeof import("expo-crypto")>("expo-crypto");
  const migrations =
    jest.requireMock<typeof import("../migrations")>("../migrations");
  const filesystem =
    jest.requireMock<typeof import("expo-file-system")>("expo-file-system");
  const values = new Map(Object.entries(state));
  jest.mocked(secure.getItemAsync).mockImplementation(async (key) => {
    return values.get(key) ?? null;
  });
  jest.mocked(secure.setItemAsync).mockImplementation(async (key, value) => {
    values.set(key, value);
  });
  jest
    .mocked(crypto.getRandomBytesAsync)
    .mockResolvedValue(new Uint8Array(32).fill(0xaa));
  const connections: {
    getFirstAsync: jest.Mock;
    execAsync: jest.Mock;
    closeAsync: jest.Mock;
  }[] = [];
  jest.mocked(sqlite.openDatabaseAsync).mockImplementation(async (name) => {
    if (name !== ":memory:") mockFiles.add(name);
    const connection = {
      getFirstAsync: jest.fn(async (sql: string) => {
        if (sql === "PRAGMA cipher_version") return { cipher_version: "test" };
        if (sql === "PRAGMA foreign_keys") return { foreign_keys: 1 };
        return { count: 0 };
      }),
      execAsync: jest.fn().mockResolvedValue(undefined),
      closeAsync: jest.fn().mockResolvedValue(undefined),
    };
    connections.push(connection);
    return connection as unknown as import("expo-sqlite").SQLiteDatabase;
  });
  const database =
    jest.requireActual<typeof import("../database")>("../database");
  return {
    database,
    sqlite,
    secure,
    crypto,
    migrations,
    filesystem,
    connections,
  };
}

it("escapes native paths for FileSystem and preserves existing file URIs", () => {
  expect(databaseFileDirectoryUri("/synthetic/a b#%")).toBe(
    "file:///synthetic/a%20b%23%25",
  );
  expect(databaseFileDirectoryUri("file:///synthetic/a%20b")).toBe(
    "file:///synthetic/a%20b",
  );
  expect(() => databaseFileDirectoryUri("relative")).toThrow();
});

it("provisions a fresh store using a file URI for existence checks", async () => {
  const env = startup();
  await env.database.withProtectedDatabase(async () => undefined);
  expect(env.filesystem.File).toHaveBeenCalledWith(
    "file:///synthetic/a%20b%23%25",
    "foundation.db",
  );
  expect(env.sqlite.openDatabaseAsync).toHaveBeenNthCalledWith(1, ":memory:", {
    useNewConnection: true,
  });
  expect(env.sqlite.openDatabaseAsync).toHaveBeenNthCalledWith(
    2,
    "foundation.db",
  );
  expect(env.sqlite.openDatabaseAsync).toHaveBeenNthCalledWith(
    3,
    "foundation.db",
  );
  expect(jest.mocked(env.secure.setItemAsync).mock.calls).toEqual([
    [MARKER, "creating"],
    [KEY, syntheticKey],
    [MARKER, "ready"],
  ]);
  expect(env.migrations.migrateDatabase).toHaveBeenNthCalledWith(
    1,
    env.connections[1],
    true,
  );
  expect(env.migrations.migrateDatabase).toHaveBeenNthCalledWith(
    2,
    env.connections[2],
    false,
  );
  expect(env.connections[0].closeAsync).toHaveBeenCalledTimes(1);
  expect(env.connections[1].closeAsync).toHaveBeenCalledTimes(1);
});

it("opens a ready store without provisioning or replacing its key", async () => {
  const env = startup({ [MARKER]: "ready", [KEY]: syntheticKey }, [
    "foundation.db",
    "foundation.db-wal",
  ]);
  await env.database.withProtectedDatabase(async () => undefined);
  expect(env.sqlite.openDatabaseAsync).toHaveBeenCalledTimes(1);
  expect(env.sqlite.openDatabaseAsync).toHaveBeenCalledWith("foundation.db");
  expect(env.migrations.migrateDatabase).toHaveBeenCalledWith(
    env.connections[0],
    false,
  );
  expect(env.secure.setItemAsync).not.toHaveBeenCalled();
  expect(env.crypto.getRandomBytesAsync).not.toHaveBeenCalled();
});

it.each([
  [{ [MARKER]: "creating", [KEY]: syntheticKey }, ["foundation.db"]],
  [{ [MARKER]: "ready" }, ["foundation.db"]],
  [{ [MARKER]: "ready", [KEY]: syntheticKey }, []],
  [{}, ["foundation.db-wal"]],
])("leaves ambiguous storage untouched", async (state, files) => {
  const env = startup(state, files);
  await expect(
    env.database.withProtectedDatabase(async () => undefined),
  ).rejects.toThrow("Storage recovery required");
  expect(env.sqlite.openDatabaseAsync).not.toHaveBeenCalled();
  expect(env.secure.setItemAsync).not.toHaveBeenCalled();
  expect(env.crypto.getRandomBytesAsync).not.toHaveBeenCalled();
});
