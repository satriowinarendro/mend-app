import React from "react";
import { act, render, waitFor } from "@testing-library/react-native";
import type { M1State } from "../../features/practices/types";
import type { PlanItem, TodayPlans } from "../../features/plans/types";
import { TodayScreen } from "../TodayScreens";
import { localClock } from "../../features/today/rules";

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

function item(day: string, title: string): PlanItem {
  return {
    title,
    day,
    time: null,
    weekdays: [],
    promise: true,
    reminderTime: null,
    planId: title,
    creationOrder: 1,
    ref: title,
    sourceDay: day,
    revision: 1,
    outcome: null,
  };
}

it("ignores a previous day's late Today read after the new day is ready", async () => {
  const first = new Date(2026, 11, 21, 17, 30);
  const second = new Date(2026, 11, 22, 8, 0);
  const firstDay = localClock(first).day;
  const secondDay = localClock(second).day;
  const old = deferred<TodayPlans>();
  const readPlans = jest.fn(async (day: string): Promise<TodayPlans> =>
    day === firstDay
      ? old.promise
      : { items: [item(secondDay, "New plan")], earlierOpen: [] },
  );
  const state: M1State = {
    calendarDay: firstDay,
    setupComplete: true,
    discovery: [],
    activeIds: [],
    savedIds: [],
    contexts: {},
    pauses: {},
    dayChoice: null,
  };
  const dispatch = jest.fn(async () => true);
  const props = {
    state,
    dispatch,
    navigate: jest.fn(),
    back: jest.fn(),
    readPlans,
  };
  const screen = await render(
    React.createElement(TodayScreen, { ...props, now: first }),
  );
  await waitFor(() => expect(readPlans).toHaveBeenCalledWith(firstDay));
  await screen.rerender(
    React.createElement(TodayScreen, {
      ...props,
      state: { ...state, calendarDay: secondDay },
      now: second,
    }),
  );
  await waitFor(() => expect(screen.getByText("New plan")).toBeTruthy());
  await act(async () => {
    old.resolve({ items: [item(firstDay, "Old plan")], earlierOpen: [] });
    await old.promise;
  });
  expect(screen.queryByText("Old plan")).toBeNull();
  expect(screen.getByText("New plan")).toBeTruthy();
  expect(dispatch).not.toHaveBeenCalled();
  await screen.unmount();
});
