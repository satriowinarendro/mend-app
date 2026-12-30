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
import { linkedPracticeLabel } from "../PlanPracticePicker";

jest.mock("../PlanPickerDialog", () => ({
  PlanPickerDialog: (props: object) =>
    jest
      .requireActual<typeof import("react")>("react")
      .createElement("PlanPickerDialog", { ...props, testID: "plan-picker" }),
}));
jest.mock("../../notes/PlanNoteLinks", () => ({ PlanNoteLinks: () => null }));
jest.mock("../../../runtime/reminders/reminderUi", () => ({
  reminderPresentation: jest.fn(async () => ({
    state: "dormant",
    action: null,
  })),
  performReminderAction: jest.fn(),
  settleReminderSave: jest.fn(),
}));
jest.mock("react-native-safe-area-context", () => ({
  SafeAreaView: jest.requireActual("react-native").View,
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));

const safe = { contactPaused: false, fullPaused: false, rest: false };
const paused = { ...safe, contactPaused: true };
const item: PlanItem = {
  title: "Fictional plan",
  planId: "plan",
  ref: "plan~2026-12-22",
  sourceDay: "2026-12-22",
  day: "2026-12-22",
  time: 840,
  reminderTime: null,
  reminderOffsetMinutes: 15,
  weekdays: [],
  promise: false,
  practiceId: "reliable.02",
  revision: 1,
  creationOrder: 1,
  outcome: null,
};

it("creates an explicit optional link without changing the note or reminder choice", async () => {
  const save = jest.fn(async () => undefined);
  await render(
    React.createElement(PlanEditor, {
      today: item.day!,
      initial: { ...item, practiceId: null },
      sourceLinked: true,
      safety: safe,
      save,
      cancel: jest.fn(),
    }),
  );
  expect(screen.getByText("None")).toBeTruthy();
  await fireEvent.press(
    screen.getByRole("button", { name: "Link to a practice" }),
  );
  await fireEvent.press(
    screen.getByRole("radio", { name: "Check my calendar first" }),
  );
  await fireEvent.press(screen.getByRole("button", { name: "Save plan" }));
  expect(save).toHaveBeenCalledWith(
    expect.objectContaining({
      practiceId: "reliable.02",
      reminderOffsetMinutes: 15,
    }),
    false,
  );
});

it("retains a link through move and reminder edits and removes it only on request", async () => {
  const save = jest.fn(async () => undefined);
  const view = await render(
    React.createElement(PlanEditor, {
      today: item.day!,
      initial: item,
      move: true,
      safety: safe,
      save,
      cancel: jest.fn(),
    }),
  );
  await fireEvent.press(screen.getByRole("button", { name: "Date" }));
  await fireEvent(screen.getByTestId("plan-picker"), "confirm", "2026-12-23");
  await fireEvent.press(screen.getByRole("button", { name: "Save move" }));
  expect(save).toHaveBeenLastCalledWith(
    expect.objectContaining({ day: "2026-12-23", practiceId: "reliable.02" }),
    false,
  );
  await view.unmount();
  await render(
    React.createElement(PlanEditor, {
      today: item.day!,
      initial: item,
      safety: safe,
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
    expect.objectContaining({
      practiceId: "reliable.02",
      reminderOffsetMinutes: 30,
    }),
    true,
  );
  await fireEvent.press(
    screen.getByRole("button", { name: "Link to a practice" }),
  );
  await fireEvent.press(screen.getByRole("radio", { name: "None" }));
  await fireEvent.press(screen.getByRole("button", { name: "Save plan" }));
  expect(save).toHaveBeenLastCalledWith(
    expect.not.objectContaining({ practiceId: expect.anything() }),
    true,
  );
});

it("hides paused connection labels and retains an unavailable historical link", async () => {
  expect(linkedPracticeLabel("listen.01", paused)).toBe(
    "Practice hidden while paused",
  );
  expect(linkedPracticeLabel("reliable.02", paused)).toBe(
    "Check my calendar first",
  );
  expect(linkedPracticeLabel("retired.01", safe)).toBe("Practice unavailable");
  const save = jest.fn(async () => undefined);
  await render(
    React.createElement(PlanEditor, {
      today: item.day!,
      initial: { ...item, practiceId: "retired.01" },
      safety: paused,
      save,
      cancel: jest.fn(),
    }),
  );
  await fireEvent.press(
    screen.getByRole("button", { name: "Link to a practice" }),
  );
  expect(
    screen.queryByRole("radio", { name: "Ask before giving advice" }),
  ).toBeNull();
  await fireEvent.press(screen.getByRole("button", { name: "Close" }));
  await fireEvent.changeText(
    screen.getByLabelText("Plan title"),
    "Edited title",
  );
  await fireEvent.press(screen.getByRole("button", { name: "Save plan" }));
  expect(save).toHaveBeenCalledWith(
    expect.objectContaining({
      title: "Edited title",
      practiceId: "retired.01",
    }),
    false,
  );
});

it("shows the stored link on detail without exposing a paused connection label", async () => {
  await render(
    React.createElement(PlanDetail, {
      refId: item.ref,
      today: item.day!,
      readOccurrence: async () => ({ ...item, practiceId: "listen.01" }),
      safety: paused,
      edit: jest.fn(),
      record: jest.fn(),
      close: jest.fn(),
    }),
  );
  await waitFor(() =>
    expect(
      screen.getByText("Linked practice: Practice hidden while paused"),
    ).toBeTruthy(),
  );
  expect(screen.queryByText(/Ask before giving advice/)).toBeNull();
});
