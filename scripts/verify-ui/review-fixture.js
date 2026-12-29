import { PRACTICES } from "../../src/features/practices/catalog";
import { addPlanDays } from "../../src/features/plans/rules";
import {
  IMPRESSION_OPTIONS,
  IMPRESSION_QUESTIONS,
} from "../../src/features/review/types";
import {
  weekRange,
  historyWeekEnd,
} from "../../src/screens/review/reviewPresentation";

// All sources and impressions are fictional and live only in this browser tab.
export function createReviewFixture(journal, today, seeded) {
  const assessments = new Map();
  const ids = ["decisions.01", "listen.01", "reliable.01"];
  const practice = (id) => PRACTICES.find((item) => item.id === id);
  const key = (id, end) => id + "|" + end;
  function seed(offset, id, option) {
    const date = addPlanDays(today, offset);
    const item = practice(id);
    const answer = item.checkIn.options.find((value) => value.key === option);
    void journal.apply({
      id: journal.makeId(),
      blockId: journal.makeId(),
      type: "setAnswer",
      day: date,
      zone: "UTC",
      expectedRevision: null,
      answer: {
        practiceId: id,
        practiceLabel: item.label,
        questionVersion: item.checkIn.version,
        question: item.checkIn.question,
        answerKey: answer.key,
        answerLabel: answer.label,
      },
    });
  }
  if (seeded) {
    seed(0, ids[0], "v2_choice_1");
    seed(-2, ids[0], "v2_choice_2");
    seed(-3, ids[0], "no_occasion");
    seed(-8, ids[0], "v2_choice_1");
    seed(-24, ids[0], "mixed");
    seed(-1, ids[1], "v2_choice_2");
  }
  const answers = () =>
    journal.list().flatMap((day) => {
      const note = journal.read(day);
      return note.blocks
        .filter((block) => block.kind === "answer")
        .map((block) => ({
          day,
          noteId: note.id,
          blockId: block.id,
          archived: note.archived,
          ...block.answer,
        }));
    });
  async function readPractices(activeIds) {
    if (!seeded)
      return activeIds.map((id) => ({
        id,
        label: practice(id)?.label ?? id,
        active: true,
        saved: false,
        recordedDays: 0,
      }));
    return ids.map((id) => ({
      id,
      label: practice(id)?.label ?? id,
      active: activeIds.includes(id),
      saved: id === ids[2] && !activeIds.includes(id),
      recordedDays: answers().filter((answer) => answer.practiceId === id)
        .length,
    }));
  }
  async function readWeek(endDay, practiceId) {
    const range = weekRange(endDay);
    const selected = answers().filter(
      (answer) => answer.practiceId === practiceId,
    );
    return {
      ...range,
      answers: selected.filter(
        (answer) => answer.day >= range.startDay && answer.day <= endDay,
      ),
      plans:
        seeded &&
        practiceId === ids[0] &&
        today >= range.startDay &&
        today <= endDay
          ? [
              {
                ref: "p1",
                planId: "p1",
                practiceId,
                day: today,
                title: "Ask about the appointment",
                outcome: null,
              },
            ]
          : [],
      assessment: assessments.get(key(practiceId, endDay)) ?? null,
      referenceAvailable: selected.some(
        (answer) =>
          answer.day >= addPlanDays(range.startDay, -7) &&
          answer.day < range.startDay,
      ),
    };
  }
  async function readHistory(id, before) {
    const ends = new Set([
      today,
      ...answers()
        .filter((answer) => answer.practiceId === id)
        .map((answer) =>
          answer.day >= addPlanDays(today, -6)
            ? today
            : historyWeekEnd(answer.day),
        ),
    ]);
    for (const assessment of assessments.values())
      if (assessment.practiceId === id) ends.add(assessment.endDay);
    const ranges = [...ends]
      .filter((end) => !before || end < before)
      .sort()
      .reverse()
      .map(weekRange);
    return { ranges, nextBefore: null };
  }
  async function save(draft) {
    const { startDay, endDay, practiceId, mode, answerKey } = draft;
    const previous = assessments.get(key(practiceId, endDay));
    const option = IMPRESSION_OPTIONS[mode].find(
      (item) => item.key === answerKey,
    );
    assessments.set(key(practiceId, endDay), {
      startDay,
      endDay,
      practiceId,
      mode,
      answerKey,
      answerLabel: option.label,
      question: IMPRESSION_QUESTIONS[mode],
      revision: (previous?.revision ?? 0) + 1,
      referenceStartDay:
        mode === "comparison" ? addPlanDays(startDay, -7) : null,
      referenceEndDay: mode === "comparison" ? addPlanDays(startDay, -1) : null,
    });
  }
  async function remove(item) {
    assessments.delete(key(item.practiceId, item.endDay));
  }
  return { readPractices, readWeek, readHistory, save, remove };
}
