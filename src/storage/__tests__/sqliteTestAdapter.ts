/// <reference types="node" />
import { DatabaseSync, SQLInputValue } from "node:sqlite";
import type { SQLiteDatabase } from "expo-sqlite";

// Host SQLite exercises SQL ordering and rollback. Native SQLCipher needs Android evidence.
export function createTestDatabase() {
  const native = new DatabaseSync(":memory:");
  native.exec("PRAGMA foreign_keys = ON");
  let failOn: string | undefined;
  let failRead: string | undefined;
  let failRun: string | undefined;
  const api = {
    async execAsync(sql: string) {
      native.exec(sql);
      if (failOn && sql.includes(failOn)) throw new Error("Injected failure");
    },
    async getFirstAsync<T>(sql: string, ...params: SQLInputValue[]) {
      if (failRead && sql.includes(failRead))
        throw new Error("Injected read failure");
      return (native.prepare(sql).get(...params) as T | undefined) ?? null;
    },
    async getAllAsync<T>(sql: string, ...params: SQLInputValue[]) {
      return native.prepare(sql).all(...params) as T[];
    },
    async runAsync(sql: string, ...params: SQLInputValue[]) {
      const result = native.prepare(sql).run(...params);
      if (failRun && sql.includes(failRun))
        throw new Error("Injected write failure");
      return result;
    },
    async withTransactionAsync(operation: () => Promise<void>) {
      native.exec("BEGIN");
      try {
        await operation();
        native.exec("COMMIT");
      } catch (error) {
        native.exec("ROLLBACK");
        throw error;
      }
    },
  };
  return {
    db: api as unknown as SQLiteDatabase,
    native,
    failAfter(sql?: string) {
      failOn = sql;
    },
    failRead(sql: string) {
      failRead = sql;
    },
    failAfterRun(sql?: string) {
      failRun = sql;
    },
    close() {
      native.close();
    },
  };
}
