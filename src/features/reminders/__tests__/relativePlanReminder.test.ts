import { cleanPlanDraft, localPlanInstant } from "../../plans/rules";
import {
  MAX_REMINDER_OFFSET_MINUTES,
  planReminderIntent,
  relativeReminderInstant,
  REMINDER_MAX_LATENESS_MS,
} from "../planReminder";
import type { PlanDraft } from "../../plans/types";

const draft: PlanDraft = {
  title: "Fictional plan",
  day: "2027-03-14",
  time: 210,
  weekdays: [],
  promise: false,
  reminderTime: null,
  reminderOffsetMinutes: 0,
};

it("F11 resolves zero and elapsed offsets across dates, weeks and DST", () => {
  const due = localPlanInstant(draft.day!, draft.time!)!;
  expect(relativeReminderInstant(draft.day, draft.time, 0)).toBe(due);
  expect(relativeReminderInstant(draft.day, draft.time, 1440)).toBe(
    due - 1440 * 60_000,
  );
  expect(
    relativeReminderInstant(draft.day, draft.time, MAX_REMINDER_OFFSET_MINUTES),
  ).toBe(due - 52 * 7 * 24 * 60 * 60_000);
  const intent = planReminderIntent({
    ...draft,
    ref: "ref",
    reminderOffsetMinutes: 1440,
  });
  const trigger = due - 1440 * 60_000;
  expect(intent?.trigger).toBe(trigger);
  const nextMidnight = new Date(trigger);
  nextMidnight.setHours(24, 0, 0, 0);
  expect(intent?.expires).toBe(
    Math.min(trigger + REMINDER_MAX_LATENESS_MS, nextMidnight.getTime()),
  );
  if (Intl.DateTimeFormat().resolvedOptions().timeZone === "America/New_York") {
    expect(due).toBe(Date.parse("2027-03-14T03:30:00-04:00"));
    expect(relativeReminderInstant(draft.day, draft.time, 60)).toBe(
      Date.parse("2027-03-14T01:30:00-05:00"),
    );
    expect(relativeReminderInstant("2027-03-14", 150, 0)).toBeNull();
    expect(() => cleanPlanDraft({ ...draft, time: 150 })).toThrow(
      "valid local time",
    );
  }
});

it("F11 validates relative preferences and keeps legacy times separate", () => {
  expect(cleanPlanDraft(draft).reminderOffsetMinutes).toBe(0);
  for (const offset of [-1, 0.5, MAX_REMINDER_OFFSET_MINUTES + 1, NaN]) {
    expect(() =>
      cleanPlanDraft({ ...draft, reminderOffsetMinutes: offset }),
    ).toThrow();
    expect(relativeReminderInstant(draft.day, draft.time, offset)).toBeNull();
  }
  expect(() => cleanPlanDraft({ ...draft, day: null, time: null })).toThrow();
  expect(() => cleanPlanDraft({ ...draft, time: null })).toThrow();
  expect(() => cleanPlanDraft({ ...draft, reminderTime: 60 })).toThrow();
  expect(relativeReminderInstant("2027-02-30", 60, 0, 123)).toBeNull();
  expect(relativeReminderInstant(null, 60, 0)).toBeNull();
  expect(
    planReminderIntent({ ...draft, ref: "repeat", weekdays: [1] }),
  ).toBeNull();
  expect(
    cleanPlanDraft({
      ...draft,
      reminderOffsetMinutes: undefined,
      reminderTime: 60,
    }),
  ).toEqual({
    title: draft.title,
    day: draft.day,
    time: draft.time,
    weekdays: [],
    promise: false,
    reminderTime: 60,
  });
});

it("F11 uses the captured due instant when the device zone changes", () => {
  const fixedInstant =
    localPlanInstant(draft.day!, draft.time!)! + 5 * 3600_000;
  expect(relativeReminderInstant(draft.day, draft.time, 60, fixedInstant)).toBe(
    fixedInstant - 3600_000,
  );
  expect(
    planReminderIntent({
      ...draft,
      ref: "fixed",
      fixedInstant,
      reminderOffsetMinutes: 60,
    })?.trigger,
  ).toBe(fixedInstant - 3600_000);
});
