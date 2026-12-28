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
jest.mock("../../notes/PlanNoteLinks", () => ({ PlanNoteLinks: () => null }));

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
  await fireEvent.changeText(
    screen.getByLabelText("Reminder time (optional)"),
    "13:05",
  );
  await fireEvent.press(screen.getByRole("button", { name: "Save plan" }));
  expect(save).toHaveBeenLastCalledWith(
    expect.objectContaining({ reminderTime: 785 }),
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
