import React from "react";
import {
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react-native";
import { Body } from "../../../components/ui";
import { localClock } from "../../../features/today/rules";
import type { CapacityServices } from "../../capacity/capacityServices";
import { ReminderDestinationScreen } from "../ReminderDestinationScreen";
import { CapacityEditorBlocked } from "../../capacity/useCapacityFlow";

jest.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));

const transition = {
  kind: "transition" as const,
  id: "t1",
  label: "After work",
  revision: 1,
  trigger: 10,
};
const plan = {
  kind: "plan" as const,
  ref: "p1",
  title: "A plan",
  promise: true,
  revision: 1,
  trigger: 10,
};
function services(): CapacityServices {
  return {
    captureLog: (id, level) => ({
      id,
      level,
      type: "log",
      day: localClock(new Date()).day,
      zone: "UTC",
      recordedAt: Date.now(),
      offsetMinutes: 0,
    }),
    applyCapacity: jest.fn(async () => null),
    applyThought: jest.fn(async () => null),
    readEvents: jest.fn(async () => []),
    readEntry: jest.fn(async () => null),
  };
}
const renderPlan = (ref: string) =>
  React.createElement(Body, null, "Plan detail " + ref);

it("F11: a stale grouped selection exposes no previous titles or actions", async () => {
  const resolve = jest
    .fn()
    .mockResolvedValueOnce([plan, transition])
    .mockResolvedValue([]);
  await render(
    React.createElement(ReminderDestinationScreen, {
      resolve,
      renderPlan,
      capacity: services(),
      guardedLog: jest.fn(),
      makeId: () => "id",
      close: jest.fn(),
    }),
  );
  await waitFor(() =>
    expect(screen.getByRole("button", { name: "A plan, Plan" })).toBeTruthy(),
  );
  await fireEvent.press(screen.getByRole("button", { name: "A plan, Plan" }));
  expect(screen.queryByRole("button", { name: /^A plan,/ })).toBeNull();
  expect(screen.queryByRole("button", { name: /^After work,/ })).toBeNull();
  expect(
    screen.getByText("This reminder is no longer available."),
  ).toBeTruthy();
});

it("F11: opening and skipping a transition writes nothing", async () => {
  const capacity = services();
  const close = jest.fn();
  await render(
    React.createElement(ReminderDestinationScreen, {
      resolve: async () => [transition],
      renderPlan,
      capacity,
      guardedLog: jest.fn(),
      makeId: () => "id",
      close,
    }),
  );
  await waitFor(() =>
    expect(screen.getByRole("button", { name: "Skip" })).toBeTruthy(),
  );
  await fireEvent.press(screen.getByRole("button", { name: "Skip" }));
  expect(capacity.applyCapacity).not.toHaveBeenCalled();
  expect(close).toHaveBeenCalled();
});

it("F11: a transition that becomes stale before logging writes nothing", async () => {
  const capacity = services();
  const resolve = jest
    .fn()
    .mockResolvedValueOnce([transition])
    .mockResolvedValue([]);
  await render(
    React.createElement(ReminderDestinationScreen, {
      resolve,
      renderPlan,
      capacity,
      guardedLog: jest.fn(async () => {
        throw new CapacityEditorBlocked();
      }),
      makeId: () => "id",
      close: jest.fn(),
    }),
  );
  await waitFor(() =>
    expect(screen.getByRole("button", { name: "Low" })).toBeTruthy(),
  );
  await fireEvent.press(screen.getByRole("button", { name: "Low" }));
  await waitFor(() =>
    expect(
      screen.getByText("This reminder is no longer available."),
    ).toBeTruthy(),
  );
  expect(capacity.applyCapacity).not.toHaveBeenCalled();
});
