import React from "react";
import {
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react-native";
import type { PlanItem } from "../../../features/plans/types";
import { PlanEditor } from "../PlanEditor";
import { PlanDetail } from "../PlanDetail";
import {
  performReminderAction,
  reminderPresentation,
} from "../../../runtime/reminders/reminderUi";

jest.mock("../../../runtime/reminders/reminderUi", () => ({
  reminderPresentation: jest.fn(),
  performReminderAction: jest.fn(),
  settleReminderSave: jest.fn(),
}));
jest.mock("../PlanPickerDialog", () => ({
  PlanPickerDialog: (props: object) =>
    jest
      .requireActual<typeof import("react")>("react")
      .createElement("PlanPickerDialog", {
        ...props,
        testID: "plan-picker",
      }),
}));
jest.mock("../../notes/PlanNoteLinks", () => ({ PlanNoteLinks: () => null }));
jest.mock("react-native-safe-area-context", () => ({
  SafeAreaView: jest.requireActual("react-native").View,
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));

async function pick(label: string, value: string) {
  await fireEvent.press(screen.getByRole("button", { name: label }));
  await fireEvent(screen.getByTestId("plan-picker"), "confirm", value);
}

const item: PlanItem = {
  title: "Fictional plan",
  planId: "plan",
  ref: "plan~2026-12-22",
  sourceDay: "2026-12-22",
  day: "2026-12-22",
  time: 840,
  reminderTime: 780,
  weekdays: [],
  promise: false,
  revision: 1,
  creationOrder: 1,
  outcome: null,
};

it("F07: an unrelated edit leaves an old time dormant, while editing the time explicitly requests delivery", async () => {
  const save = jest.fn(async () => undefined);
  const view = await render(
    React.createElement(PlanEditor, {
      today: item.day!,
      initial: item,
      save,
      cancel: jest.fn(),
    }),
  );
  await fireEvent.changeText(
    screen.getByLabelText("Plan title"),
    "Updated plan",
  );
  await fireEvent.press(screen.getByRole("button", { name: "Save plan" }));
  expect(save).toHaveBeenLastCalledWith(
    expect.objectContaining({ title: "Updated plan" }),
    false,
  );
  await fireEvent.press(screen.getByRole("button", { name: "Reminder" }));
  await fireEvent.press(
    screen.getByRole("radio", { name: "30 minutes before" }),
  );
  await fireEvent.press(screen.getByRole("button", { name: "Save plan" }));
  expect(save).toHaveBeenLastCalledWith(
    expect.objectContaining({ reminderTime: null, reminderOffsetMinutes: 30 }),
    true,
  );
  await view.unmount();
});

it("F11: status distinguishes scheduled, paused, dormant and expired requests", async () => {
  const props = {
    refId: item.ref,
    today: item.day!,
    readOccurrence: jest.fn(async () => item),
    edit: jest.fn(),
    record: jest.fn(),
    close: jest.fn(),
  };
  const cases = [
    ["scheduled", /Reminder set for/],
    ["paused", /is paused/],
    ["dormant", /Notifications are not scheduled/],
    ["expired", /has passed or was already used/],
  ] as const;
  for (const [state, label] of cases) {
    jest
      .mocked(reminderPresentation)
      .mockResolvedValue({ state, action: null });
    const view = await render(React.createElement(PlanDetail, props));
    await waitFor(() => expect(screen.getByText(label)).toBeTruthy());
    expect(
      screen.queryByRole("button", { name: "Review permission" }),
    ).toBeNull();
    await view.unmount();
  }
});

it("F11: permission review is deliberate and refreshes status without changing the plan", async () => {
  jest
    .mocked(reminderPresentation)
    .mockResolvedValue({ state: "needs_attention", action: "exact_settings" });
  jest.mocked(performReminderAction).mockResolvedValue(true);
  const edit = jest.fn();
  const view = await render(
    React.createElement(PlanDetail, {
      refId: item.ref,
      today: item.day!,
      readOccurrence: jest.fn(async () => item),
      edit,
      record: jest.fn(),
      close: jest.fn(),
    }),
  );
  await waitFor(() =>
    expect(
      screen.getByRole("button", { name: "Review permission" }),
    ).toBeTruthy(),
  );
  expect(performReminderAction).not.toHaveBeenCalled();
  const reads = jest.mocked(reminderPresentation).mock.calls.length;
  await fireEvent.press(
    screen.getByRole("button", { name: "Review permission" }),
  );
  expect(performReminderAction).toHaveBeenCalledWith("exact_settings");
  await waitFor(() =>
    expect(jest.mocked(reminderPresentation).mock.calls.length).toBeGreaterThan(
      reads,
    ),
  );
  expect(edit).not.toHaveBeenCalled();
  await view.unmount();
});

it("F11: relative presets follow due edits across dates and survive a move", async () => {
  const save = jest.fn(async () => undefined);
  await render(
    React.createElement(PlanEditor, {
      today: item.day!,
      initial: { ...item, reminderTime: null, reminderOffsetMinutes: 30 },
      move: true,
      save,
      cancel: jest.fn(),
    }),
  );
  await pick("Date", "2026-12-23");
  await pick("Due time (optional)", "00:15");
  await fireEvent.press(screen.getByRole("button", { name: "Save move" }));
  expect(save).toHaveBeenCalledWith(
    expect.objectContaining({
      day: "2026-12-23",
      time: 15,
      reminderTime: null,
      reminderOffsetMinutes: 30,
    }),
    false,
  );
});

it("F11: custom choices validate, cancel without activation, and remove explicitly", async () => {
  const save = jest.fn(async () => undefined);
  await render(
    React.createElement(PlanEditor, {
      today: item.day!,
      initial: { ...item, reminderTime: null, reminderOffsetMinutes: 90 },
      save,
      cancel: jest.fn(),
    }),
  );
  await fireEvent.press(screen.getByRole("button", { name: "Reminder" }));
  await fireEvent.press(screen.getByRole("radio", { name: /Custom/ }));
  await fireEvent.changeText(screen.getByLabelText("Amount"), "53");
  await fireEvent.press(screen.getByRole("radio", { name: "Weeks" }));
  await fireEvent.press(
    screen.getByRole("button", { name: "Use custom reminder" }),
  );
  expect(
    screen.getByText("Enter a whole number within 52 weeks."),
  ).toBeTruthy();
  await fireEvent.press(
    screen.getByRole("button", { name: "Back to reminders" }),
  );
  await fireEvent.press(screen.getByRole("button", { name: "Close" }));
  await fireEvent.press(screen.getByRole("button", { name: "Save plan" }));
  expect(save).toHaveBeenLastCalledWith(
    expect.objectContaining({ reminderOffsetMinutes: 90 }),
    false,
  );
  await fireEvent.press(screen.getByRole("button", { name: "Reminder" }));
  await fireEvent.press(screen.getByRole("radio", { name: /Custom/ }));
  expect(screen.getByLabelText("Amount").props.value).toBe("53");
  expect(
    screen.getByRole("radio", { name: "Weeks" }).props.accessibilityState
      .checked,
  ).toBe(true);
  await fireEvent.changeText(screen.getByLabelText("Amount"), "2");
  await fireEvent.press(screen.getByRole("radio", { name: "Days" }));
  await fireEvent.press(
    screen.getByRole("button", { name: "Use custom reminder" }),
  );
  await fireEvent.press(screen.getByRole("button", { name: "Save plan" }));
  expect(save).toHaveBeenLastCalledWith(
    expect.objectContaining({
      reminderTime: null,
      reminderOffsetMinutes: 2880,
    }),
    true,
  );
  await fireEvent.press(screen.getByRole("button", { name: "Reminder" }));
  await fireEvent.press(screen.getByRole("radio", { name: "No reminder" }));
  await fireEvent.press(screen.getByRole("button", { name: "Save plan" }));
  expect(save).toHaveBeenLastCalledWith(
    expect.objectContaining({ reminderTime: null }),
    false,
  );
});

it("F11: legacy saved time survives an Anytime edit and opening the picker", async () => {
  const save = jest.fn(async () => undefined);
  await render(
    React.createElement(PlanEditor, {
      today: item.day!,
      initial: { ...item, time: null },
      save,
      cancel: jest.fn(),
    }),
  );
  await fireEvent.press(screen.getByRole("button", { name: "Reminder" }));
  expect(
    screen.getByRole("radio", { name: /Saved time/ }).props.accessibilityState
      .checked,
  ).toBe(true);
  expect(
    screen.getByRole("radio", { name: "At due time" }).props.accessibilityState
      .disabled,
  ).toBe(true);
  await fireEvent.press(screen.getByRole("button", { name: "Close" }));
  await fireEvent.press(screen.getByRole("button", { name: "Save plan" }));
  expect(save).toHaveBeenLastCalledWith(
    expect.objectContaining({ time: null, reminderTime: 780 }),
    false,
  );
});

it("F11: a move removes an unanchored relative reminder only on save", async () => {
  const save = jest.fn(async () => undefined);
  await render(
    React.createElement(PlanEditor, {
      today: item.day!,
      initial: { ...item, reminderTime: null, reminderOffsetMinutes: 30 },
      move: true,
      save,
      cancel: jest.fn(),
    }),
  );
  await fireEvent.press(
    screen.getByRole("button", { name: "Due time (optional)" }),
  );
  await fireEvent(screen.getByTestId("plan-picker"), "dismiss");
  expect(screen.queryByTestId("plan-picker")).toBeNull();
  await fireEvent.press(screen.getByRole("button", { name: "Set to Anytime" }));
  expect(
    screen.getByText("Removing the date or due time will remove the reminder."),
  ).toBeTruthy();
  await pick("Due time (optional)", "00:15");
  await fireEvent.press(screen.getByRole("button", { name: "Save move" }));
  expect(save).toHaveBeenLastCalledWith(
    expect.objectContaining({ reminderOffsetMinutes: 30 }),
    false,
  );
  await fireEvent.press(screen.getByRole("button", { name: "Set to Anytime" }));
  await fireEvent.press(screen.getByRole("button", { name: "Save move" }));
  expect(save).toHaveBeenLastCalledWith(
    expect.objectContaining({ time: null, reminderTime: null }),
    false,
  );
});

it("F11: moving an absolute reminder to Later removes it, while changing due time preserves it", async () => {
  const save = jest.fn(async () => undefined);
  await render(
    React.createElement(PlanEditor, {
      today: item.day!,
      initial: item,
      move: true,
      save,
      cancel: jest.fn(),
    }),
  );
  await fireEvent.press(screen.getByRole("button", { name: "Set to Anytime" }));
  await fireEvent.press(screen.getByRole("button", { name: "Save move" }));
  expect(save).toHaveBeenLastCalledWith(
    expect.objectContaining({ reminderTime: 780 }),
    false,
  );
  await fireEvent.press(screen.getByRole("switch", { name: "Set a date" }));
  await fireEvent.press(screen.getByRole("button", { name: "Save move" }));
  expect(save).toHaveBeenLastCalledWith(
    expect.objectContaining({ day: null, reminderTime: null }),
    false,
  );
});

it("F11: reselecting a relative preset explicitly requests delivery", async () => {
  const save = jest.fn(async () => undefined);
  await render(
    React.createElement(PlanEditor, {
      today: item.day!,
      initial: { ...item, reminderTime: null, reminderOffsetMinutes: 30 },
      save,
      cancel: jest.fn(),
    }),
  );
  await fireEvent.press(screen.getByRole("button", { name: "Reminder" }));
  await fireEvent.press(
    screen.getByRole("radio", { name: "30 minutes before" }),
  );
  await fireEvent.press(screen.getByRole("button", { name: "Save plan" }));
  expect(save).toHaveBeenLastCalledWith(
    expect.objectContaining({ reminderOffsetMinutes: 30 }),
    true,
  );
});

it("F07: date and time picks cancel without changing the draft and preserve Later", async () => {
  const save = jest.fn(async () => undefined);
  await render(
    React.createElement(PlanEditor, {
      today: item.day!,
      initial: { ...item, reminderTime: null },
      sourceLinked: true,
      save,
      cancel: jest.fn(),
    }),
  );
  await fireEvent.press(screen.getByRole("button", { name: "Date" }));
  expect(screen.getByTestId("plan-picker").props.value).toBe(item.day);
  await fireEvent(screen.getByTestId("plan-picker"), "dismiss");
  await fireEvent.press(
    screen.getByRole("button", { name: "Due time (optional)" }),
  );
  expect(screen.getByTestId("plan-picker").props.value).toBe("14:00");
  await fireEvent(screen.getByTestId("plan-picker"), "dismiss");
  await fireEvent.press(screen.getByRole("button", { name: "Save plan" }));
  expect(save).toHaveBeenLastCalledWith(
    expect.objectContaining({ day: item.day, time: 840 }),
    false,
  );
  await fireEvent.press(screen.getByRole("switch", { name: "Set a date" }));
  await fireEvent.press(screen.getByRole("button", { name: "Save plan" }));
  expect(save).toHaveBeenLastCalledWith(
    expect.objectContaining({ day: null, time: null }),
    false,
  );
});

it("F11: explicitly selecting a reminder activates a repeating plan", async () => {
  const save = jest.fn(async () => undefined);
  await render(
    React.createElement(PlanEditor, {
      today: item.day!,
      initial: { ...item, reminderTime: null, weekdays: [2, 4] },
      save,
      cancel: jest.fn(),
    }),
  );
  await pick("Start date", "2026-12-24");
  await pick("Due time (optional)", "00:15");
  await fireEvent.press(screen.getByRole("button", { name: "Reminder" }));
  await fireEvent.press(
    screen.getByRole("radio", { name: "30 minutes before" }),
  );
  await fireEvent.press(screen.getByRole("button", { name: "Save plan" }));
  expect(save).toHaveBeenLastCalledWith(
    expect.objectContaining({
      day: "2026-12-24",
      time: 15,
      weekdays: [2, 4],
      reminderOffsetMinutes: 30,
    }),
    true,
  );
});

it("F11: snoozing changes only the reminder and refreshes detail", async () => {
  const snooze = jest.fn(async (_ref: string, _revision: number) => undefined);
  const canSnooze = jest.fn(async () => true);
  let current = item;
  jest
    .mocked(reminderPresentation)
    .mockResolvedValue({ state: "scheduled", action: null });
  await render(
    React.createElement(PlanDetail, {
      refId: item.ref,
      today: item.day!,
      readOccurrence: async () => current,
      edit: jest.fn(),
      record: jest.fn(),
      close: jest.fn(),
      canSnooze,
      snooze: async (ref, revision) => {
        await snooze(ref, revision);
        current = {
          ...item,
          revision: 2,
          reminderSnoozeInstant: Date.parse("2026-12-22T13:10:00Z"),
        };
      },
    }),
  );
  await waitFor(() =>
    expect(
      screen.getByRole("button", { name: "Snooze reminder by 10 min" }),
    ).toBeTruthy(),
  );
  await fireEvent.press(
    screen.getByRole("button", { name: "Snooze reminder by 10 min" }),
  );
  expect(snooze).toHaveBeenCalledWith(item.ref, item.revision);
  await waitFor(() =>
    expect(screen.getByText(/Reminder snoozed until/)).toBeTruthy(),
  );
  expect(current.time).toBe(item.time);
});
