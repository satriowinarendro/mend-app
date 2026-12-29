import { addPlanDays, planWeekday } from "../../features/plans/rules";
import type { ReviewAnswer, ReviewRange } from "../../features/review/types";
import { formatDay } from "../plans/planPresentation";

export function weekRange(endDay: string): ReviewRange {
  return { startDay: addPlanDays(endDay, -6), endDay };
}

export function weekLabel(range: ReviewRange): string {
  const short = (day: string) =>
    new Intl.DateTimeFormat(undefined, {
      month: "short",
      day: "numeric",
      timeZone: "UTC",
    }).format(new Date(day + "T12:00:00Z"));
  return (
    short(range.startDay) +
    " - " +
    short(range.endDay) +
    ", " +
    range.endDay.slice(0, 4)
  );
}

export function reviewDays(range: ReviewRange): string[] {
  return Array.from({ length: 7 }, (_, index) =>
    addPlanDays(range.endDay, -index),
  );
}

export function answerGroups(answers: ReviewAnswer[]) {
  const groups = new Map<
    string,
    {
      id: string;
      question: string;
      version: number;
      count: number;
      options: Map<string, { key: string; label: string; count: number }>;
    }
  >();
  // Each source date contributes at most once for the selected practice.
  const seen = new Set<string>();
  for (const answer of answers) {
    if (seen.has(answer.day)) continue;
    seen.add(answer.day);
    const groupId = JSON.stringify([answer.questionVersion, answer.question]);
    let group = groups.get(groupId);
    if (!group) {
      group = {
        id: groupId,
        question: answer.question,
        version: answer.questionVersion,
        count: 0,
        options: new Map(),
      };
      groups.set(groupId, group);
    }
    group.count++;
    const optionId = JSON.stringify([answer.answerKey, answer.answerLabel]);
    const option = group.options.get(optionId) ?? {
      key: answer.answerKey,
      label: answer.answerLabel,
      count: 0,
    };
    option.count++;
    group.options.set(optionId, option);
  }
  return [...groups.values()]
    .sort((a, b) => a.version - b.version)
    .map((group) => ({
      ...group,
      options: [...group.options.values()],
    }));
}

export function sourceDayLabel(day: string): string {
  return formatDay(day);
}

// Older history uses Monday-to-Sunday weeks, while the current view rolls daily.
export function historyWeekEnd(day: string): string {
  return addPlanDays(day, (7 - planWeekday(day)) % 7);
}
