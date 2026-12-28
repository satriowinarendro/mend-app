import * as SQLite from "expo-sqlite";
import * as SecureStore from "expo-secure-store";
import * as Crypto from "expo-crypto";
import { saveFixture } from "../database";

jest.mock("expo-sqlite", () => ({
  defaultDatabaseDirectory: "/synthetic",
  openDatabaseAsync: jest.fn(),
}));
jest.mock("expo-secure-store", () => ({
  getItemAsync: jest.fn(),
  setItemAsync: jest.fn(),
}));
jest.mock("expo-crypto", () => ({ getRandomBytesAsync: jest.fn() }));
jest.mock("expo-file-system", () => ({
  File: jest.fn().mockImplementation(() => ({ exists: false })),
}));

it("closes the cipher probe before provisioning when SQLCipher is unavailable", async () => {
  const probe = {
    getFirstAsync: jest.fn().mockResolvedValue(null),
    closeAsync: jest.fn().mockResolvedValue(undefined),
  };
  jest.mocked(SecureStore.getItemAsync).mockResolvedValue(null);
  jest
    .mocked(SQLite.openDatabaseAsync)
    .mockResolvedValue(probe as unknown as SQLite.SQLiteDatabase);

  await expect(saveFixture()).rejects.toThrow("SQLCipher unavailable");

  expect(SQLite.openDatabaseAsync).toHaveBeenCalledTimes(1);
  expect(SQLite.openDatabaseAsync).toHaveBeenCalledWith(":memory:", {
    useNewConnection: true,
  });
  expect(probe.getFirstAsync).toHaveBeenCalledWith("PRAGMA cipher_version");
  expect(probe.closeAsync).toHaveBeenCalledTimes(1);
  expect(Crypto.getRandomBytesAsync).not.toHaveBeenCalled();
  expect(SecureStore.setItemAsync).not.toHaveBeenCalled();
});
