import React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { ActionButton, Body } from "../../components/ui";
import { readM1State } from "../../storage/m1Repository";
import type { M1State } from "../../features/practices/types";
import { M1Provider } from "../M1Provider";
import { reconcileReminders } from "../reminders/reminderCoordinator";

jest.mock("../../storage/m1Repository", () => ({
  readM1State: jest.fn(),
  applyM1Command: jest.fn(),
}));
jest.mock("../reminders/reminderCoordinator", () => ({
  reconcileReminders: jest.fn(async () => undefined),
}));

const initial: M1State = {
  calendarDay: "2026-12-23",
  setupComplete: false,
  discovery: [],
  activeIds: [],
  savedIds: [],
  contexts: {},
  pauses: {},
  dayChoice: null,
};

test("M0.3: retry opens storage again and shows the existing loading gate on a fast failure", async () => {
  jest.useFakeTimers();
  try {
    jest
      .mocked(readM1State)
      .mockRejectedValueOnce(new Error("private detail"))
      .mockRejectedValueOnce(new Error("private detail"))
      .mockResolvedValueOnce(initial);

    await render(
      React.createElement(
        M1Provider,
        {
          fallback: (error: string | null, retry: () => void) =>
            React.createElement(
              React.Fragment,
              null,
              React.createElement(
                Body,
                null,
                error ?? "Opening protected storage…",
              ),
              error
                ? React.createElement(ActionButton, {
                    label: "Try again",
                    onPress: retry,
                  })
                : null,
            ),
        } as React.ComponentProps<typeof M1Provider>,
        React.createElement(Body, null, "Ready"),
      ),
    );
    expect(screen.getByText(/Protected storage is unavailable/)).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Try again" }));
    expect(readM1State).toHaveBeenCalledTimes(2);
    expect(screen.getByText("Opening protected storage…")).toBeTruthy();
    expect(screen.queryByText(/private detail/)).toBeNull();
    await act(async () => jest.advanceTimersByTime(500));
    expect(screen.getByText(/Protected storage is unavailable/)).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Try again" }));
    expect(readM1State).toHaveBeenCalledTimes(3);
    expect(screen.getByText("Ready")).toBeTruthy();
  } finally {
    jest.useRealTimers();
  }
});

test("F11: an active app refreshes recurring coverage when the local date changes", async () => {
  jest.useFakeTimers();
  jest.setSystemTime(new Date(2026, 11, 23, 23, 59, 50));
  try {
    jest.mocked(readM1State).mockResolvedValue(initial);
    jest.mocked(reconcileReminders).mockClear();
    const providerProps = {
      fallback: () => null,
      children: React.createElement(Body, null, "Ready"),
    };
    await render(React.createElement(M1Provider, providerProps));
    expect(reconcileReminders).toHaveBeenCalled();
    const calls = jest.mocked(reconcileReminders).mock.calls.length;
    await act(async () => jest.advanceTimersByTime(15_000));
    expect(jest.mocked(reconcileReminders).mock.calls.length).toBeGreaterThan(
      calls,
    );
  } finally {
    jest.useRealTimers();
  }
});
