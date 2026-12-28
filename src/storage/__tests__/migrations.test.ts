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
      user_version: 3,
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
    test.native.exec("PRAGMA user_version = 4");
    await expect(migrateDatabase(test.db, false)).rejects.toThrow(
      "Storage recovery required",
    );
    expect(test.native.prepare("PRAGMA user_version").get()).toMatchObject({
      user_version: 4,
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
      user_version: 3,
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

it("D03 upgrades v2 atomically and preserves M1 records across an interrupted v3 migration", async () => {
  const test = createTestDatabase();
  try {
    await migrateDatabase(test.db, true);
    test.native.exec(`
      DROP TABLE applied_plan_commands;
      DROP TABLE plan_occurrence_overrides;
      DROP TABLE plan_occurrences;
      DROP TABLE plan_versions;
      DROP TABLE plans;
      INSERT INTO fixture VALUES (1, 'Synthetic fixture');
      UPDATE preferences SET setup_complete = 1 WHERE id = 1;
      INSERT INTO discovery_preferences VALUES ('trust');
      INSERT INTO day_choices VALUES ('2026-12-21', 'home', 1);
      PRAGMA user_version = 2;
    `);
    test.failAfter("PRAGMA user_version = 3");
    await expect(migrateDatabase(test.db, false)).rejects.toThrow(
      "Injected failure",
    );
    expect(test.native.prepare("PRAGMA user_version").get()).toMatchObject({
      user_version: 2,
    });
    expect(
      test.native
        .prepare("SELECT name FROM sqlite_master WHERE name = 'plans'")
        .get(),
    ).toBeUndefined();
    expect(test.native.prepare("SELECT body FROM fixture").get()).toMatchObject(
      { body: "Synthetic fixture" },
    );
    test.failAfter();
    await migrateDatabase(test.db, false);
    await migrateDatabase(test.db, false);
    expect(test.native.prepare("PRAGMA user_version").get()).toMatchObject({
      user_version: 3,
    });
    expect(
      test.native.prepare("SELECT setup_complete FROM preferences").get(),
    ).toMatchObject({ setup_complete: 1 });
    expect(
      test.native.prepare("SELECT key FROM discovery_preferences").get(),
    ).toMatchObject({ key: "trust" });
    expect(
      test.native.prepare("SELECT rest FROM day_choices").get(),
    ).toMatchObject({ rest: 1 });
    expect(
      test.native.prepare("SELECT count(*) AS n FROM plans").get(),
    ).toMatchObject({ n: 0 });
  } finally {
    test.close();
  }
});

it("D03 fails closed when the v2 baseline is incomplete", async () => {
  const test = createTestDatabase();
  try {
    test.native.exec(`
      CREATE TABLE fixture (id INTEGER PRIMARY KEY, body TEXT NOT NULL);
      CREATE TABLE preferences (id INTEGER PRIMARY KEY, setup_complete INTEGER);
      PRAGMA user_version = 2;
    `);
    await expect(migrateDatabase(test.db, false)).rejects.toThrow(
      "Storage recovery required",
    );
    expect(test.native.prepare("PRAGMA user_version").get()).toMatchObject({
      user_version: 2,
    });
    expect(
      test.native
        .prepare("SELECT name FROM sqlite_master WHERE name = 'plans'")
        .get(),
    ).toBeUndefined();
  } finally {
    test.close();
  }
});
