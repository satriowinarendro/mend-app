import React from "react";
import { fireEvent, render, waitFor } from "@testing-library/react-native";
import type { M1State } from "../../features/practices/types";
import type { PlanItem } from "../../features/plans/types";
import { localClock } from "../../features/today/rules";
import { DayScreen, PauseScreen, TodayScreen } from "../TodayScreens";

jest.mock("../settings/DailyCheckInControls", () => ({
  CapacityReminderAction: () => null,
  DailyCheckInAction: () => null,
}));

const now = new Date(2026, 11, 23, 18, 30);
const day = localClock(now).day;
const state: M1State = {
  calendarDay: day,
  setupComplete: true,
  discovery: [],
  activeIds: ["reliable.02"],
  savedIds: [],
  contexts: {},
  pauses: {},
  dayChoice: null,
};

function plan(): PlanItem {
  return {
    ref: "plan-1",
    planId: "plan-1",
    title: "Pick up groceries",
    day,
    sourceDay: day,
    time: 17 * 60 + 30,
    weekdays: [],
    promise: false,
    reminderTime: null,
    revision: 1,
    creationOrder: 1,
    outcome: null,
  };
}

it("P02/P03 gives a due plan the hero and retains the practice and reflection actions", async () => {
  const openPlan = jest.fn();
  const openQuickCheckIn = jest.fn();
  const openJournal = jest.fn();
  const navigate = jest.fn();
  const screen = await render(
    React.createElement(TodayScreen, {
      state,
      now,
      dispatch: jest.fn(async () => true),
      navigate,
      back: jest.fn(),
      readPlans: async () => ({ items: [plan()], earlierOpen: [] }),
      openPlan,
      openQuickCheckIn,
      openJournal,
    }),
  );
  await waitFor(() =>
    expect(screen.getByText("Pick up groceries")).toBeTruthy(),
  );
  await fireEvent.press(screen.getByRole("button", { name: "Open plan" }));
  await fireEvent.press(screen.getByRole("button", { name: "Quick check-in" }));
  await fireEvent.press(screen.getByRole("button", { name: "My practices" }));
  await fireEvent.press(
    screen.getByRole("button", { name: "Today’s journal" }),
  );
  await fireEvent.press(screen.getByRole("button", { name: "Review my week" }));
  expect(openPlan).toHaveBeenCalledWith("plan-1");
  expect(openQuickCheckIn).toHaveBeenCalledWith(day);
  expect(openJournal).toHaveBeenCalledWith(day);
  expect(navigate).toHaveBeenCalledWith("practices");
  expect(navigate).toHaveBeenCalledWith("review");
  expect(screen.queryByText("Your day")).toBeNull();
  expect(screen.queryByText(/View day/)).toBeNull();
  await screen.unmount();
});

it("P02 keeps the full practice and hides its cue when suggestions are paused", async () => {
  const props = {
    state,
    now,
    dispatch: jest.fn(async () => true),
    navigate: jest.fn(),
    back: jest.fn(),
    openQuickCheckIn: jest.fn(),
  };
  const screen = await render(React.createElement(TodayScreen, props));
  expect(
    screen.getByText("New request? Check the calendar first."),
  ).toBeTruthy();
  expect(screen.getByRole("button", { name: "Quick check-in" })).toBeTruthy();
  await screen.rerender(
    React.createElement(TodayScreen, {
      ...props,
      state: { ...state, dayChoice: { day, dayType: "home", rest: true } },
    }),
  );
  expect(
    screen.queryByText("New request? Check the calendar first."),
  ).toBeNull();
  expect(screen.getByText(/Suggestions are paused/)).toBeTruthy();
  expect(
    screen.getByRole("button", { name: "Manage my practices" }),
  ).toBeTruthy();
  await screen.unmount();
});

it("P02 keeps an Anytime plan in the summary below the full practice", async () => {
  const openPlan = jest.fn();
  const screen = await render(
    React.createElement(TodayScreen, {
      state,
      now,
      dispatch: jest.fn(async () => true),
      navigate: jest.fn(),
      back: jest.fn(),
      readPlans: async () => ({
        items: [{ ...plan(), time: null }],
        earlierOpen: [],
      }),
      openPlan,
      openQuickCheckIn: jest.fn(),
    }),
  );
  await waitFor(() =>
    expect(
      screen.getByRole("button", { name: "Pick up groceries, Anytime" }),
    ).toBeTruthy(),
  );
  expect(screen.queryByRole("button", { name: "Open plan" })).toBeNull();
  await fireEvent.press(
    screen.getByRole("button", { name: "Pick up groceries, Anytime" }),
  );
  expect(openPlan).toHaveBeenCalledWith("plan-1");
  await screen.unmount();
});

it("P02 keeps an Anytime plan featured when there is no eligible practice cue", async () => {
  const openPlan = jest.fn();
  const screen = await render(
    React.createElement(TodayScreen, {
      state: { ...state, activeIds: [] },
      now,
      dispatch: jest.fn(async () => true),
      navigate: jest.fn(),
      back: jest.fn(),
      readPlans: async () => ({
        items: [{ ...plan(), time: null }],
        earlierOpen: [],
      }),
      openPlan,
    }),
  );
  await waitFor(() =>
    expect(screen.getByRole("button", { name: "Open plan" })).toBeTruthy(),
  );
  await fireEvent.press(screen.getByRole("button", { name: "Open plan" }));
  expect(openPlan).toHaveBeenCalledWith("plan-1");
  await screen.unmount();
});

it("P04 changes only today's rest and retains the legacy day type through both routes", async () => {
  const currentDay = localClock(new Date()).day;
  const dispatch = jest.fn(async () => true);
  const props = {
    state: {
      ...state,
      calendarDay: currentDay,
      dayChoice: { day: currentDay, dayType: "home" as const, rest: false },
    },
    dispatch,
    navigate: jest.fn(),
    back: jest.fn(),
  };
  const screen = await render(React.createElement(DayScreen, props));
  await fireEvent.press(screen.getByRole("button", { name: "Rest today" }));
  expect(dispatch).toHaveBeenLastCalledWith({
    type: "setDayChoice",
    day: currentDay,
    dayType: "home",
    rest: true,
  });
  await screen.rerender(
    React.createElement(PauseScreen, {
      ...props,
      state: {
        ...props.state,
        dayChoice: { ...props.state.dayChoice, rest: true },
      },
    }),
  );
  await fireEvent.press(
    screen.getByRole("button", { name: "End rest for today" }),
  );
  expect(dispatch).toHaveBeenLastCalledWith({
    type: "setDayChoice",
    day: currentDay,
    dayType: "home",
    rest: false,
  });
  expect(dispatch).toHaveBeenCalledTimes(2);
  await screen.unmount();
});

it("P04 refuses rest changes while the day snapshot is stale and reports write failure", async () => {
  const currentDay = localClock(new Date()).day;
  const dispatch = jest.fn(async () => false);
  const props = {
    state: { ...state, calendarDay: "2000-01-01" },
    dispatch,
    navigate: jest.fn(),
    back: jest.fn(),
  };
  const screen = await render(React.createElement(PauseScreen, props));
  expect(screen.queryByRole("button", { name: "Rest today" })).toBeNull();
  await screen.rerender(
    React.createElement(PauseScreen, {
      ...props,
      state: { ...state, calendarDay: currentDay },
    }),
  );
  await fireEvent.press(screen.getByRole("button", { name: "Rest today" }));
  expect(
    screen.getByText("The change could not be saved. Please try again."),
  ).toBeTruthy();
  await screen.unmount();
});
