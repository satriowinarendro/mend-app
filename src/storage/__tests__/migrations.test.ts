import { migrateDatabase } from "../migrations";
import { createTestDatabase } from "./sqliteTestAdapter";

it("upgrades v1 without losing the protected fixture", async () => {
  const test = createTestDatabase();
  try {
    test.native.exec(`
      CREATE TABLE fixture (id INTEGER PRIMARY KEY CHECK (id = 1), body TEXT NOT NULL);
      INSERT INTO fixture VALUES (1, 'Fictional journal entry');
      PRAGMA user_version = 1;
    `);
    await migrateDatabase(test.db, false);
    expect(test.native.prepare("PRAGMA user_version").get()).toMatchObject({
      user_version: 2,
    });
    expect(test.native.prepare("SELECT body FROM fixture").get()).toMatchObject(
      {
        body: "Fictional journal entry",
      },
    );
    await migrateDatabase(test.db, false);
    expect(
      test.native.prepare("SELECT count(*) AS n FROM preferences").get(),
    ).toMatchObject({ n: 1 });
  } finally {
    test.close();
  }
});

it("rolls back schema and version on failure and rejects unknown versions", async () => {
  const test = createTestDatabase();
  try {
    test.native.exec(`
      CREATE TABLE fixture (id INTEGER PRIMARY KEY CHECK (id = 1), body TEXT NOT NULL);
      INSERT INTO fixture VALUES (1, 'Fictional journal entry');
      PRAGMA user_version = 1;
    `);
    test.failAfter("PRAGMA user_version = 2");
    await expect(migrateDatabase(test.db, false)).rejects.toThrow(
      "Injected failure",
    );
    expect(test.native.prepare("PRAGMA user_version").get()).toMatchObject({
      user_version: 1,
    });
    expect(test.native.prepare("SELECT body FROM fixture").get()).toMatchObject(
      { body: "Fictional journal entry" },
    );
    expect(
      test.native
        .prepare("SELECT name FROM sqlite_master WHERE name = 'preferences'")
        .get(),
    ).toBeUndefined();
    test.native.exec("PRAGMA user_version = 3");
    await expect(migrateDatabase(test.db, false)).rejects.toThrow(
      "Storage recovery required",
    );
    expect(test.native.prepare("PRAGMA user_version").get()).toMatchObject({
      user_version: 3,
    });
  } finally {
    test.close();
  }
});

it("creates fresh stores only when explicitly initializing", async () => {
  const test = createTestDatabase();
  try {
    await expect(migrateDatabase(test.db, false)).rejects.toThrow();
    await migrateDatabase(test.db, true);
    expect(test.native.prepare("PRAGMA user_version").get()).toMatchObject({
      user_version: 2,
    });
    expect(test.native.prepare("SELECT * FROM fixture").all()).toHaveLength(0);
  } finally {
    test.close();
  }
});

it("preserves an invalid v1 store without advancing its version", async () => {
  const test = createTestDatabase();
  try {
    test.native.exec("PRAGMA user_version = 1");
    await expect(migrateDatabase(test.db, false)).rejects.toThrow();
    expect(test.native.prepare("PRAGMA user_version").get()).toMatchObject({
      user_version: 1,
    });
    expect(
      test.native
        .prepare("SELECT name FROM sqlite_master WHERE name = 'preferences'")
        .get(),
    ).toBeUndefined();
  } finally {
    test.close();
  }
});
