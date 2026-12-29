import { withProtectedDatabase } from "../database";
import { migrateDatabase } from "../migrations";
import { saveNote } from "../noteRepository";
import { applyJournalCommand } from "../journalRepository";
import { createPlan } from "../planRepository";
import {
  decodePortableBackup,
  encodePortableBackup,
  readPortableSnapshot,
  stagePortableBackup,
} from "../portableBackup";
import { createTestDatabase } from "./sqliteTestAdapter";

jest.mock("../database", () => ({ withProtectedDatabase: jest.fn() }));
jest.mock("../../runtime/reminders/reminderCoordinator", () => ({
  reminderSafeMutation: async (
    _db: unknown,
    operation: () => Promise<unknown>,
  ) => operation(),
}));
jest.mock("expo-crypto", () => {
  const crypto =
    jest.requireActual<typeof import("node:crypto")>("node:crypto");
  return {
    randomUUID: crypto.randomUUID,
    CryptoDigestAlgorithm: { SHA256: "SHA-256" },
    digestStringAsync: async (_algorithm: string, value: string) =>
      crypto.createHash("sha256").update(value).digest("hex"),
  };
});

it("D05 / D06 restores records written through the app repositories", async () => {
  const source = createTestDatabase(),
    target = createTestDatabase();
  try {
    await migrateDatabase(source.db, true);
    await migrateDatabase(target.db, true);
    jest
      .mocked(withProtectedDatabase)
      .mockImplementation((operation) => operation(source.db));
    const note = await saveNote(
      {
        day: "2026-12-21",
        zone: "UTC",
        body: "Fictional private text",
        title: null,
        category: "Example",
        tags: ["Personal"],
        pinned: false,
        showOnToday: false,
      },
      "note-command",
    );
    await applyJournalCommand({
      id: "journal-command",
      day: "2026-12-21",
      zone: "UTC",
      type: "appendText",
      blockId: "journal-block",
      text: "Fictional journal entry",
    });
    await createPlan(
      {
        title: "Fictional plan",
        day: "2026-12-22",
        time: 600,
        weekdays: [],
        promise: true,
        reminderTime: null,
      },
      "plan-command",
      note.id,
    );
    const snapshot = await readPortableSnapshot(source.db);
    const decoded = decodePortableBackup(encodePortableBackup(snapshot));
    await stagePortableBackup(target.db, decoded, { pauses: [], restDays: [] });
    const restored = await readPortableSnapshot(target.db);
    expect(restored.records).toEqual(snapshot.records);
    expect(restored.records.note_plan_links).toHaveLength(1);
    expect(restored.records.note_blocks.length).toBeGreaterThan(1);
    expect(
      target.native
        .prepare("SELECT count(*) n FROM applied_plan_commands")
        .get(),
    ).toMatchObject({ n: 0 });
  } finally {
    source.close();
    target.close();
  }
});
