import React from "react";
import {
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react-native";
import { TransitionRemindersScreen } from "../TransitionRemindersScreen";
import { ReminderSettingsScreen } from "../ReminderSettingsScreen";
import type { TransitionReminder } from "../../../storage/transitionReminderRepository";

jest.mock("react-native-safe-area-context", () => ({
  SafeAreaView: jest.requireActual("react-native").View,
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
jest.mock("../../plans/PlanPickerDialog", () => ({
  PlanPickerDialog: (props: object) =>
    jest
      .requireActual<typeof import("react")>("react")
      .createElement("PlanPickerDialog", {
        ...props,
        testID: "time-picker",
      }),
}));

it("Q248: transitions start empty and require explicit time, days and enable", async () => {
  let rows: TransitionReminder[] = [];
  const list = jest.fn(async () => rows);
  const save = jest.fn(
    async (draft: Omit<TransitionReminder, "id" | "revision">) => {
      const item = { ...draft, id: "1", revision: 1 };
      rows = [item];
      return item;
    },
  );
  const settle = jest.fn(async () => null);
  await render(
    React.createElement(TransitionRemindersScreen, {
      list,
      save,
      settle,
      remove: jest.fn(async () => undefined),
      readPresentation: jest.fn(async () => ({
        state: "scheduled" as const,
        action: null,
      })),
      review: jest.fn(async () => true),
      back: jest.fn(),
    }),
  );
  await waitFor(() =>
    expect(screen.getByText("No reminders set.")).toBeTruthy(),
  );
  await fireEvent.press(screen.getByRole("button", { name: "Add reminder" }));
  expect(
    screen.getByRole("switch", { name: "Enabled" }).props.accessibilityState
      .checked,
  ).toBe(false);
  await fireEvent.press(screen.getByRole("button", { name: "Save reminder" }));
  expect(save).not.toHaveBeenCalled();
  await fireEvent.changeText(screen.getByLabelText("Label"), "After work");
  await fireEvent.press(screen.getByRole("button", { name: "Time" }));
  await fireEvent(screen.getByTestId("time-picker"), "confirm", "18:30");
  await fireEvent.press(screen.getByRole("radio", { name: "Weekdays" }));
  await fireEvent.press(screen.getByRole("switch", { name: "Enabled" }));
  await fireEvent.press(screen.getByRole("button", { name: "Save reminder" }));
  await waitFor(() =>
    expect(screen.getByRole("button", { name: /^After work,/ })).toBeTruthy(),
  );
  expect(save).toHaveBeenCalledWith(
    {
      label: "After work",
      minute: 1110,
      weekdays: [1, 2, 3, 4, 5],
      enabled: true,
    },
    undefined,
  );
  expect(settle).toHaveBeenCalledWith("1", true);
});

it("Q248: cancel and removal preserve existing entries until confirmation", async () => {
  const item = {
    id: "1",
    revision: 2,
    label: "Lunch",
    minute: 720,
    weekdays: [0, 6],
    enabled: false,
  };
  const remove = jest.fn(async () => undefined);
  await render(
    React.createElement(TransitionRemindersScreen, {
      list: async () => [item],
      save: jest.fn(),
      settle: jest.fn(),
      remove,
      readPresentation: jest.fn(),
      review: jest.fn(),
      back: jest.fn(),
    }),
  );
  await waitFor(() =>
    expect(screen.getByRole("button", { name: /^Lunch,/ })).toBeTruthy(),
  );
  await fireEvent.press(screen.getByRole("button", { name: /^Lunch,/ }));
  await fireEvent.changeText(screen.getByLabelText("Label"), "Break");
  await fireEvent.press(screen.getByRole("button", { name: "Close" }));
  expect(screen.getByText("Discard your changes?")).toBeTruthy();
  await fireEvent.press(screen.getByRole("button", { name: "Keep editing" }));
  await fireEvent.press(
    screen.getByRole("button", { name: "Remove reminder" }),
  );
  expect(remove).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByRole("button", { name: "Cancel removal" }));
  await fireEvent.press(
    screen.getByRole("button", { name: "Remove reminder" }),
  );
  await fireEvent.press(
    screen.getByRole("button", { name: "Confirm removal" }),
  );
  expect(remove).toHaveBeenCalledWith({ id: "1", revision: 2 });
});

it("Q248: viewing settings never requests notification permission", async () => {
  const reviewNotifications = jest.fn(async () => true);
  const openTransitions = jest.fn();
  await render(
    React.createElement(ReminderSettingsScreen, {
      readNotifications: async () => "permission_required" as const,
      reviewNotifications,
      readTransitionCount: async () => ({ total: 0, enabled: 0 }),
      openTransitions,
      openPause: jest.fn(),
      back: jest.fn(),
    }),
  );
  await waitFor(() =>
    expect(screen.getByText("Permission needed")).toBeTruthy(),
  );
  expect(reviewNotifications).not.toHaveBeenCalled();
  await fireEvent.press(
    screen.getByRole("button", { name: /^Notifications,/ }),
  );
  expect(reviewNotifications).toHaveBeenCalledWith("permission_required");
  await fireEvent.press(
    screen.getByRole("button", { name: /^Capacity reminders,/ }),
  );
  expect(openTransitions).toHaveBeenCalled();
});

it("requires explicit review before resuming an imported transition reminder", async () => {
  const item: TransitionReminder = {
    id: "1",
    revision: 2,
    label: "After work",
    minute: 1110,
    weekdays: [1, 2, 3, 4, 5],
    enabled: true,
    reminderReviewRequired: true,
  };
  const save = jest.fn(async () => ({
    ...item,
    reminderReviewRequired: false,
  }));
  const settle = jest.fn(async () => null);
  await render(
    React.createElement(TransitionRemindersScreen, {
      list: async () => [item],
      save,
      settle,
      remove: jest.fn(),
      readPresentation: jest.fn(async () => ({
        state: "dormant" as const,
        action: null,
      })),
      review: jest.fn(),
      back: jest.fn(),
    }),
  );
  await waitFor(() =>
    expect(screen.getByRole("button", { name: /^After work,/ })).toBeTruthy(),
  );
  await fireEvent.press(screen.getByRole("button", { name: /^After work,/ }));
  expect(
    screen.getByText("Imported reminders stay off until reviewed."),
  ).toBeTruthy();
  await fireEvent.press(
    screen.getByRole("button", { name: "Resume reminder" }),
  );
  await fireEvent.press(screen.getByRole("button", { name: "Save reminder" }));
  await waitFor(() =>
    expect(save).toHaveBeenCalledWith(
      {
        label: "After work",
        minute: 1110,
        weekdays: [1, 2, 3, 4, 5],
        enabled: true,
      },
      { id: "1", revision: 2 },
      true,
    ),
  );
  expect(settle).toHaveBeenCalledWith("1", true);
});
