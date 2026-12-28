import { getPractice, PRACTICES, type Safety } from "../../practices/catalog";
import {
  answerLabelForDay,
  answerSnapshot,
  getJournalOffer,
  getWritePreview,
  groupQuickPractices,
  matchesCurrentAnswer,
  NEUTRAL_PROMPT,
  promptById,
  quickPractices,
  searchQuickPractices,
  searchWritingPrompts,
  templatePrompts,
  WRITING_PROMPTS,
  WRITING_TEMPLATES,
  WRITING_TOPICS,
} from "../guidance";

const safe: Safety = { contactPaused: false, fullPaused: false, rest: false };
const paused: Safety = { ...safe, contactPaused: true };
const day = "2026-12-22";

test("daily offers use only the main practice's eligible prompts and stay stable", () => {
  const offer = getJournalOffer(day, ["decisions.01"], safe);
  expect(offer?.text).toBe("Whose plans might change if I say yes?");
  expect(getJournalOffer(day, ["decisions.01"], safe)).toEqual(offer);
  expect(getJournalOffer(day, ["presence.01"], safe)).toBeNull();
  expect(getJournalOffer(day, ["repair.01"], safe)).toBeNull();
  expect(getJournalOffer(day, ["honesty.01"], safe)).toBeNull();
  expect(getJournalOffer(day, ["space.03"], safe)).toBeNull();
  expect(getJournalOffer(day, [], safe)).toBeNull();
  expect(getJournalOffer(day, ["decisions.01"], paused)).toBeNull();
});

test("manual previews never expose context-only questions and fall back to neutral", () => {
  let preview = getWritePreview(day, ["decisions.01"], safe);
  const seen = new Set<string>();
  for (let i = 0; i < 5; i++) {
    seen.add(preview.id);
    expect(
      preview.id === NEUTRAL_PROMPT.id ||
        WRITING_PROMPTS.find((item) => item.id === preview.id)?.selection ===
          "default_eligible",
    ).toBe(true);
    preview = getWritePreview(day, ["decisions.01"], safe, preview.id);
  }
  expect(seen.has(NEUTRAL_PROMPT.id)).toBe(true);
  expect(getWritePreview(day, ["decisions.01"], paused)).toEqual(
    NEUTRAL_PROMPT,
  );
  expect(getWritePreview(day, [], safe)).toEqual(NEUTRAL_PROMPT);
});

test("all 42 main practices cycle only through eligible questions and the neutral starter", () => {
  for (const practice of PRACTICES) {
    const seen = new Set<string>();
    let preview = getWritePreview(day, [practice.id], safe);
    while (!seen.has(preview.id)) {
      seen.add(preview.id);
      const source = WRITING_PROMPTS.find((item) => item.id === preview.id);
      expect(
        preview.id === NEUTRAL_PROMPT.id ||
          (source?.selection === "default_eligible" &&
            source.area === practice.area),
      ).toBe(true);
      preview = getWritePreview(day, [practice.id], safe, preview.id);
    }
    expect(seen.has(NEUTRAL_PROMPT.id)).toBe(true);
    expect(getWritePreview(day, [practice.id], paused)).toEqual(NEUTRAL_PROMPT);
  }
});

test("explicit topic search includes context-only questions and all five templates have stable IDs", () => {
  expect(WRITING_PROMPTS).toHaveLength(28);
  expect(
    WRITING_PROMPTS.filter((item) => item.selection === "default_eligible"),
  ).toHaveLength(13);
  expect(
    WRITING_PROMPTS.filter((item) => item.selection === "context_only"),
  ).toHaveLength(15);
  expect(WRITING_TOPICS).toHaveLength(6);
  expect(
    searchWritingPrompts("still willing", "Decisions & teamwork"),
  ).toHaveLength(1);
  expect(searchWritingPrompts("still willing", "Trust & honesty")).toHaveLength(
    0,
  );
  expect(searchWritingPrompts("nothing matches this")).toHaveLength(0);
  expect(promptById("journal.neutral")).toEqual(NEUTRAL_PROMPT);
  expect(WRITING_TEMPLATES).toHaveLength(5);
  for (const template of WRITING_TEMPLATES) {
    const prompts = templatePrompts(template);
    expect(prompts.map((prompt) => prompt.text)).toEqual(template.prompts);
    expect(new Set(prompts.map((prompt) => prompt.id)).size).toBe(
      prompts.length,
    );
    expect(prompts.every((prompt) => prompt.templateId === template.id)).toBe(
      true,
    );
  }
});

test("quick choices deduplicate, respect pauses and do not suggest space.03", () => {
  expect(
    quickPractices(["decisions.01", "decisions.01", "listen.01"], safe).map(
      (practice) => practice.id,
    ),
  ).toEqual(["decisions.01", "listen.01"]);
  expect(quickPractices(["space.03", "decisions.01"], safe)).toHaveLength(1);
  expect(quickPractices(["decisions.01"], paused)).toHaveLength(0);
  const all = searchQuickPractices("", safe);
  const grouped = groupQuickPractices(all).flatMap(
    (section) => section.practices,
  );
  expect(all).toHaveLength(PRACTICES.length);
  expect(new Set(grouped.map((practice) => practice.id)).size).toBe(all.length);
  expect(
    searchQuickPractices("discuss it with your partner", safe).length,
  ).toBeGreaterThan(0);
  expect(
    searchQuickPractices("", paused).every(
      (practice) => practice.scope === "private",
    ),
  ).toBe(true);
  expect(searchQuickPractices("no such practice", safe)).toHaveLength(0);
});

test("answers preserve version and wording, including historical mixed labels", () => {
  const practice = getPractice("decisions.01")!;
  const mixed = answerSnapshot(practice, "mixed", day, day)!;
  expect(mixed.answerLabel).toBe("It varied today");
  expect(answerLabelForDay("mixed", mixed.answerLabel, day, "2026-12-23")).toBe(
    "It varied that day",
  );
  expect(matchesCurrentAnswer(mixed, practice, day, "2026-12-23")).toBe(true);
  expect(
    matchesCurrentAnswer(
      { ...mixed, questionVersion: 999 },
      practice,
      day,
      day,
    ),
  ).toBe(false);
  expect(
    matchesCurrentAnswer(
      { ...mixed, question: "Older wording" },
      practice,
      day,
      day,
    ),
  ).toBe(false);
  expect(answerSnapshot(practice, "invalid", day, day)).toBeNull();
});
