import React from "react";
import { fireEvent, render } from "@testing-library/react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { browsePractices, PRACTICES } from "../../features/practices/catalog";
import type { M1State } from "../../features/practices/types";
import { localClock } from "../../features/today/rules";
import type { M1ScreenProps } from "../M1Shared";
import { CatalogScreen } from "../CatalogScreen";

const safe = {
  contactPaused: false,
  fullPaused: false,
  rest: false,
};

function fixture(overrides: Partial<M1State> = {}): M1State {
  return {
    calendarDay: localClock(new Date()).day,
    setupComplete: true,
    discovery: [],
    activeIds: [],
    savedIds: [],
    contexts: {},
    pauses: {},
    dayChoice: null,
    ...overrides,
  };
}

function props(
  state: M1State,
  extras: Partial<M1ScreenProps> = {},
): M1ScreenProps {
  return {
    state,
    dispatch: jest.fn(async () => true),
    navigate: jest.fn(),
    back: jest.fn(),
    ...extras,
  };
}

const safeAreaWrapper = ({ children }: React.PropsWithChildren) =>
  React.createElement(
    SafeAreaProvider,
    {
      initialMetrics: {
        frame: { x: 0, y: 0, width: 390, height: 844 },
        insets: { top: 0, right: 0, bottom: 0, left: 0 },
      },
    },
    children,
  );

function renderCatalog(state: M1State, extras: Partial<M1ScreenProps> = {}) {
  return render(React.createElement(CatalogScreen, props(state, extras)), {
    wrapper: safeAreaWrapper,
  });
}

it("CAT-01 shows all eligible practices once with a labelled live count", async () => {
  const screen = await renderCatalog(fixture());

  expect(screen.getByLabelText("Search practices")).toBeTruthy();
  expect(
    screen.getByRole("button", { name: "Choose topic, current: All topics" }),
  ).toBeTruthy();
  expect(screen.getByText(`${PRACTICES.length} practices`)).toBeTruthy();
  expect(new Set(PRACTICES.map((practice) => practice.id)).size).toBe(
    PRACTICES.length,
  );
  expect(browsePractices("", safe)).toHaveLength(PRACTICES.length);
  expect(screen.getByRole("button", { name: PRACTICES[0].label })).toBeTruthy();

  await screen.unmount();
});

it("CAT-02 searches titles case insensitively, clears, and applies one topic", async () => {
  const screen = await renderCatalog(fixture());
  const search = screen.getByLabelText("Search practices");

  await fireEvent.changeText(search, "CALENDAR");
  expect(screen.getByText("1 practice")).toBeTruthy();
  expect(
    screen.getByRole("button", { name: "Check my calendar first" }),
  ).toBeTruthy();
  expect(screen.getByRole("button", { name: "Clear search" })).toBeTruthy();

  await fireEvent.press(screen.getByRole("button", { name: "Clear search" }));
  await fireEvent.press(
    screen.getByRole("button", { name: "Choose topic, current: All topics" }),
  );
  await fireEvent.press(screen.getByRole("button", { name: "Rebuild trust" }));

  const trustCount = browsePractices("", safe).filter((practice) =>
    practice.discoveryGroups.includes("trust"),
  ).length;
  expect(screen.getByText(`${trustCount} practices`)).toBeTruthy();
  expect(
    screen.getByRole("button", {
      name: "Choose topic, current: Rebuild trust",
    }),
  ).toBeTruthy();

  await screen.unmount();
});

it("CAT-03 preserves slot and return route when opening a detail", async () => {
  const navigate = jest.fn();
  const screen = await renderCatalog(fixture(), {
    params: { slot: 1, returnTo: "finish-setup" },
    navigate,
  });

  await fireEvent.press(
    screen.getByRole("button", { name: PRACTICES[0].label }),
  );
  expect(navigate).toHaveBeenCalledWith("detail", {
    id: PRACTICES[0].id,
    slot: 1,
    returnTo: "finish-setup",
  });

  await screen.unmount();
});

it("CAT-04 filters hidden titles and suppresses every cue during pauses and rest", async () => {
  const connection = PRACTICES.find(
    (practice) => practice.scope === "connection",
  )!;
  const privatePractice = PRACTICES.find(
    (practice) => practice.scope === "private",
  )!;

  for (const state of [
    fixture({
      pauses: {
        contact: { scope: "contact", startedAt: Date.now(), endsAt: null },
      },
    }),
    fixture({
      pauses: {
        full: { scope: "full", startedAt: Date.now(), endsAt: null },
      },
    }),
    fixture({
      dayChoice: { day: localClock(new Date()).day, dayType: null, rest: true },
    }),
    fixture({ calendarDay: "2000-01-01" }),
  ]) {
    const screen = await renderCatalog(state);
    expect(screen.queryByRole("button", { name: connection.label })).toBeNull();
    expect(
      screen.getByRole("button", { name: privatePractice.label }),
    ).toBeTruthy();
    expect(screen.queryByText(connection.todayReminder)).toBeNull();
    expect(screen.queryByText(privatePractice.todayReminder)).toBeNull();
    await screen.unmount();
  }
});

it("CAT-05 keeps manual-only practices available without a bundled cue", async () => {
  const practice = PRACTICES.find(
    (item) => item.checkIn.selection === "manual_only",
  )!;
  const screen = await renderCatalog(fixture());
  await fireEvent.changeText(
    screen.getByLabelText("Search practices"),
    "State my own limit",
  );

  expect(screen.getByRole("button", { name: practice.label })).toBeTruthy();
  expect(screen.queryByText(practice.todayReminder)).toBeNull();

  await screen.unmount();
});

it("CAT-06 offers a clear topic action for an empty topic search", async () => {
  const screen = await renderCatalog(fixture());
  await fireEvent.press(
    screen.getByRole("button", { name: "Choose topic, current: All topics" }),
  );
  await fireEvent.press(screen.getByRole("button", { name: "Rebuild trust" }));
  await fireEvent.changeText(
    screen.getByLabelText("Search practices"),
    "no-title-matches",
  );

  expect(screen.getByText("0 practices")).toBeTruthy();
  expect(screen.getByText("No practices match these filters.")).toBeTruthy();
  expect(screen.getByRole("button", { name: "Clear search" })).toBeTruthy();
  expect(screen.getByRole("button", { name: "Clear topic" })).toBeTruthy();

  await screen.unmount();
});
