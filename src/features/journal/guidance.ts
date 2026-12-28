import promptData from "../../../docs/content/REFLECTION_PROMPTS.json";
import templateData from "../../../docs/content/JOURNAL_TEMPLATES.json";
import {
  canBrowsePractice,
  getPractice,
  PRACTICES,
  type Practice,
  type Safety,
} from "../practices/catalog";
import { DISCOVERY_KEYS, type DiscoveryKey } from "../practices/types";
import type {
  JournalAnswerSnapshot,
  JournalBlock,
  JournalPrompt,
} from "./types";

interface WritingPrompt extends JournalPrompt {
  area: string;
  topic: string;
  selection: "default_eligible" | "context_only";
}

export interface WritingTemplate {
  id: string;
  name: string;
  prompts: string[];
}

export const WRITING_PROMPTS = promptData as WritingPrompt[];
export const WRITING_TEMPLATES = templateData as WritingTemplate[];
export const WRITING_TOPICS = [
  "Trust & honesty",
  "Connection & care",
  "Listening & communication",
  "Stress & boundaries",
  "Decisions & teamwork",
  "Appreciation & growth",
] as const;

export const NEUTRAL_PROMPT: JournalPrompt = {
  id: "journal.neutral",
  text: "What’s on my mind?",
};

export type AnswerBlock = Extract<JournalBlock, { kind: "answer" }>;

function snapshot(prompt: WritingPrompt): JournalPrompt {
  return { id: prompt.id, text: prompt.text };
}

function eligiblePrompts(
  activeIds: readonly string[],
  safety: Safety,
): WritingPrompt[] {
  if (safety.contactPaused || safety.fullPaused || safety.rest) return [];
  const main = getPractice(activeIds[0] ?? "");
  if (
    !main ||
    main.id === "space.03" ||
    main.checkIn.selection === "manual_only"
  )
    return [];
  return WRITING_PROMPTS.filter(
    (prompt) =>
      prompt.area === main.area && prompt.selection === "default_eligible",
  );
}

// Stable for a local day and main practice, without reading or saving journal text.
function startingIndex(day: string, size: number): number {
  let hash = 0;
  for (const character of day)
    hash = (hash * 31 + character.charCodeAt(0)) >>> 0;
  return size ? hash % size : 0;
}

export function getJournalOffer(
  day: string,
  activeIds: readonly string[],
  safety: Safety,
): JournalPrompt | null {
  const prompts = eligiblePrompts(activeIds, safety);
  if (!prompts.length) return null;
  return snapshot(prompts[startingIndex(day, prompts.length)]);
}

// Manual previews can cycle through eligible questions and the neutral starter.
// Topic browsing is the only route to context-only questions.
export function getWritePreview(
  day: string,
  activeIds: readonly string[],
  safety: Safety,
  previousId?: string,
): JournalPrompt {
  const prompts = eligiblePrompts(activeIds, safety);
  if (!prompts.length) return NEUTRAL_PROMPT;
  const start = startingIndex(day, prompts.length);
  const ordered = [...prompts.slice(start), ...prompts.slice(0, start)];
  const options = [...ordered.map(snapshot), NEUTRAL_PROMPT];
  if (!previousId) return options[0];
  const index = options.findIndex((option) => option.id === previousId);
  return options[(index + 1) % options.length];
}

export function templatePrompts(template: WritingTemplate): JournalPrompt[] {
  return template.prompts.map((text, index) => ({
    id: `${template.id}.${index}`,
    text,
    templateId: template.id,
  }));
}

export function promptById(id: string): JournalPrompt | undefined {
  if (id === NEUTRAL_PROMPT.id) return NEUTRAL_PROMPT;
  const prompt = WRITING_PROMPTS.find((item) => item.id === id);
  return prompt ? snapshot(prompt) : undefined;
}

export function searchWritingPrompts(
  query: string,
  topic?: string,
): WritingPrompt[] {
  const search = query.trim().toLocaleLowerCase();
  return WRITING_PROMPTS.filter(
    (prompt) =>
      (!topic || prompt.topic === topic) &&
      (!search ||
        `${prompt.text} ${prompt.topic}`.toLocaleLowerCase().includes(search)),
  );
}

export function quickPractices(
  activeIds: readonly string[],
  safety: Safety,
): Practice[] {
  const seen = new Set<string>();
  return activeIds.slice(0, 3).flatMap((id) => {
    const practice = getPractice(id);
    if (
      !practice ||
      practice.checkIn.selection === "manual_only" ||
      seen.has(id) ||
      !canBrowsePractice(practice, safety)
    )
      return [];
    seen.add(id);
    return [practice];
  });
}

export function searchQuickPractices(
  query: string,
  safety: Safety,
  group?: DiscoveryKey,
): Practice[] {
  const search = query.trim().toLocaleLowerCase();
  return PRACTICES.filter(
    (practice) =>
      canBrowsePractice(practice, safety) &&
      (!group || practice.discoveryGroups.includes(group)) &&
      (!search ||
        `${practice.label} ${practice.checkIn.question}`
          .toLocaleLowerCase()
          .includes(search)),
  );
}

// A practice can belong to several discovery groups. Show it once in a
// cross-group result list, while retaining membership within each group.
export function groupQuickPractices(practices: readonly Practice[]) {
  const seen = new Set<string>();
  return DISCOVERY_KEYS.flatMap((key) => {
    const items = practices.filter((practice) => {
      if (seen.has(practice.id) || !practice.discoveryGroups.includes(key))
        return false;
      seen.add(practice.id);
      return true;
    });
    return items.length ? [{ key, practices: items }] : [];
  });
}

export function answerLabelForDay(
  key: string,
  label: string,
  day: string,
  today: string,
): string {
  return key === "mixed" && day < today ? "It varied that day" : label;
}

export function answerSnapshot(
  practice: Practice,
  key: string,
  day: string,
  today: string,
): JournalAnswerSnapshot | null {
  const option = practice.checkIn.options.find((item) => item.key === key);
  if (!option) return null;
  return {
    practiceId: practice.id,
    practiceLabel: practice.label,
    questionVersion: practice.checkIn.version,
    question: practice.checkIn.question,
    answerKey: option.key,
    answerLabel: answerLabelForDay(option.key, option.label, day, today),
  };
}

// A historical key alone does not establish compatibility with current wording.
export function matchesCurrentAnswer(
  answer: JournalAnswerSnapshot,
  practice: Practice,
  day: string,
  today: string,
): boolean {
  const current = answerSnapshot(practice, answer.answerKey, day, today);
  const option = practice.checkIn.options.find(
    (item) => item.key === answer.answerKey,
  );
  return Boolean(
    current &&
    current.practiceId === answer.practiceId &&
    current.questionVersion === answer.questionVersion &&
    current.question === answer.question &&
    (current.answerLabel === answer.answerLabel ||
      (answer.answerKey === "mixed" && option?.label === answer.answerLabel)),
  );
}
