import React from "react";
import { fireEvent, render } from "@testing-library/react-native";
import type { CapacityEvent } from "../../../features/journal/types";
import { CapacityPicker } from "../CapacityPicker";
import { CapacityChart } from "../CapacityChart";

function event(
  id: string,
  level: CapacityEvent["level"],
  recordedAt: number,
): CapacityEvent {
  return {
    id,
    level,
    recordedAt,
    day: "2026-12-21",
    zone: "UTC",
    offsetMinutes: 0,
    revision: 1,
  };
}

it("Q244, Q245, Q247, Q253: logs a neutral choice and keeps pause and thought separate", async () => {
  const onSelect = jest.fn();
  const onPause = jest.fn();
  const onAddThought = jest.fn();
  const screen = await render(
    React.createElement(CapacityPicker, {
      mode: "today",
      onSelect,
      onPause,
      onAddThought,
    }),
  );
  for (const label of ["Plenty", "Enough", "Low", "Drained"]) {
    expect(screen.getByRole("button", { name: label })).toBeTruthy();
    expect(
      screen.queryByRole("button", { name: label, selected: true }),
    ).toBeNull();
  }
  await fireEvent.press(screen.getByRole("button", { name: "Low" }));
  expect(onSelect).toHaveBeenCalledWith("low");
  expect(onPause).not.toHaveBeenCalled();
  await fireEvent.press(
    screen.getByRole("button", { name: "Pause reminders" }),
  );
  expect(onPause).toHaveBeenCalledTimes(1);
  await screen.rerender(
    React.createElement(CapacityPicker, {
      mode: "plans",
      onSelect,
      latest: { timeLabel: "8:20 am", level: "low" },
      onPause,
      onAddThought,
    }),
  );
  expect(screen.getByText("8:20 am · Low")).toBeTruthy();
  await fireEvent.press(screen.getByRole("button", { name: "Add a thought" }));
  expect(onAddThought).toHaveBeenCalledTimes(1);
  await screen.unmount();
});

it("Q246: only correction marks the selected level", async () => {
  const onSelect = jest.fn();
  const screen = await render(
    React.createElement(CapacityPicker, {
      mode: "sheet",
      selectedLevel: "enough",
      onSelect,
    }),
  );
  expect(
    screen.getByRole("button", { name: "Enough", selected: true }),
  ).toBeTruthy();
  await fireEvent.press(screen.getByRole("button", { name: "Drained" }));
  expect(onSelect).toHaveBeenCalledWith("drained");
  await screen.unmount();
});

it("Q254-Q257: plots each moment independently in time order with its saved zone and offset", async () => {
  const first = event("a", "enough", 10);
  const second = event("b", "low", 20);
  const third = event("c", "low", 20);
  const onEdit = jest.fn();
  const onViewList = jest.fn();
  const onLogNow = jest.fn();
  const formatTime = jest.fn((timestamp: number) =>
    timestamp === 10 ? "8:20 am" : "12:30 pm",
  );
  const screen = await render(
    React.createElement(CapacityChart, {
      events: [third, first, second],
      onEdit,
      onViewList,
      onLogNow,
      formatTime,
    }),
  );
  expect(
    screen.getByRole("button", { name: "8:20 am · Enough, entry 1 of 3" }),
  ).toBeTruthy();
  expect(formatTime).toHaveBeenCalledWith(10, "UTC", 0);
  await fireEvent.press(
    screen.getByRole("button", { name: "12:30 pm · Low, entry 2 of 3" }),
  );
  expect(onEdit).toHaveBeenCalledWith(second);
  await fireEvent.press(
    screen.getByRole("button", { name: "12:30 pm · Low, entry 3 of 3" }),
  );
  expect(onEdit).toHaveBeenLastCalledWith(third);
  await fireEvent.press(screen.getByRole("button", { name: "View list" }));
  await fireEvent.press(screen.getByRole("button", { name: "Log now" }));
  expect(onViewList).toHaveBeenCalledTimes(1);
  expect(onLogNow).toHaveBeenCalledTimes(1);
  await screen.rerender(
    React.createElement(CapacityChart, {
      events: [first],
      onEdit,
      onViewList,
      formatTime,
    }),
  );
  expect(screen.getByText("8:20 am · Enough")).toBeTruthy();
  await screen.unmount();
});

it("Q254: empty today offers Log now while empty past days have no capacity card", async () => {
  const props = {
    events: [],
    onEdit: jest.fn(),
    onViewList: jest.fn(),
    formatTime: () => "",
  };
  const screen = await render(React.createElement(CapacityChart, props));
  expect(screen.queryByText("My capacity")).toBeNull();
  await screen.rerender(
    React.createElement(CapacityChart, { ...props, onLogNow: jest.fn() }),
  );
  expect(screen.getByRole("button", { name: "Log now" })).toBeTruthy();
  expect(screen.queryByRole("button", { name: "View list" })).toBeNull();
  await screen.unmount();
});
