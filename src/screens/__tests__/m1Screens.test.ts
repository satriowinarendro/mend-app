import React from "react";
import { fireEvent, render, waitFor } from "@testing-library/react-native";
import { PRACTICES } from "../../features/practices/catalog";
import { M1State } from "../../features/practices/types";
import { DiscoveryScreen } from "../DiscoveryScreens";
import { SetupPreferencesScreen } from "../SetupDiscoveryScreen";
import { PracticeDetailScreen } from "../PracticeScreens";
import { PauseScreen, TodayScreen } from "../TodayScreens";
import { M1ScreenProps } from "../M1Shared";
import { localClock } from "../../features/today/rules";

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

function props(state: M1State, id?: string): M1ScreenProps {
  return {
    state,
    params: { id },
    dispatch: jest.fn(async () => true),
    navigate: jest.fn(),
    back: jest.fn(),
    setupDiscovery: [],
    setSetupDiscovery: jest.fn(),
  };
}

it("requires confirmation to replace a fourth practice and cancel writes nothing", async () => {
  const [first, second, third, fourth] = PRACTICES;
  const p = props(
    fixture({ activeIds: [first.id, second.id, third.id] }),
    fourth.id,
  );
  const screen = await render(React.createElement(PracticeDetailScreen, p));
  await fireEvent.press(
    screen.getByRole("button", { name: "Replace " + first.label }),
  );
  await fireEvent.press(
    screen.getByRole("button", { name: "Review replacement" }),
  );
  expect(p.dispatch).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByRole("button", { name: "Cancel change" }));
  expect(p.dispatch).not.toHaveBeenCalled();
  await fireEvent.press(
    screen.getByRole("button", { name: "Review replacement" }),
  );
  await fireEvent.press(screen.getByRole("button", { name: "Confirm change" }));
  expect(p.dispatch).toHaveBeenCalledWith({
    type: "setPractices",
    ids: [fourth.id, second.id, third.id],
    confirmed: true,
    expectedActiveIds: [first.id, second.id, third.id],
    discovery: undefined,
  });
  expect(p.navigate).toHaveBeenCalledWith("today");
  await screen.unmount();
});

it("continues from saved preferences without writing and keeps Browse available", async () => {
  const p = props(fixture({ discovery: ["trust"] }));
  const screen = await render(React.createElement(DiscoveryScreen, p));
  const preference = screen.getByRole("button", { name: "Rebuild trust" });
  expect(preference).toHaveStyle({ minHeight: 60 });
  expect(
    screen.getByRole("button", { name: "Rebuild trust", selected: true }),
  ).toBeTruthy();
  await fireEvent.press(screen.getByRole("button", { name: "Continue" }));
  expect(screen.getByText("A situation to consider")).toBeTruthy();
  expect(p.dispatch).not.toHaveBeenCalled();
  await fireEvent.press(
    screen.getByRole("button", { name: "Browse all practices" }),
  );
  expect(p.navigate).toHaveBeenCalledWith("catalog");
  expect(p.dispatch).not.toHaveBeenCalled();
  await screen.unmount();
});

it("saves edited preferences before moving to optional situations", async () => {
  const p = props(fixture());
  const screen = await render(React.createElement(DiscoveryScreen, p));
  await fireEvent.press(screen.getByRole("button", { name: "Rebuild trust" }));
  expect(
    screen.getByRole("button", { name: "Rebuild trust", selected: true }),
  ).toBeTruthy();
  await fireEvent.press(
    screen.getByRole("button", { name: "Save preferences and continue" }),
  );
  expect(screen.getByText("A situation to consider")).toBeTruthy();
  await fireEvent.press(
    screen.getByRole("button", {
      name: "I say yes before checking how a plan affects us.",
    }),
  );
  await fireEvent.press(
    screen.getByRole("button", { name: "See suggestions" }),
  );
  expect(p.dispatch).toHaveBeenCalledTimes(1);
  expect(p.dispatch).toHaveBeenCalledWith({
    type: "setDiscovery",
    keys: ["trust"],
  });
  expect(screen.getByText("Check in before I say yes")).toBeTruthy();
  expect(
    screen.getByText(
      "Affects us both? Check with my partner before I say yes.",
    ),
  ).toBeTruthy();
  await fireEvent.press(
    screen.getByRole("button", { name: "View suggestion" }),
  );
  expect(p.navigate).toHaveBeenCalledWith("detail", {
    id: "decisions.01",
  });
  expect(p.dispatch).toHaveBeenCalledTimes(1);
  await screen.unmount();
});

it("clears all topic preferences through the save path", async () => {
  const p = props(fixture({ discovery: ["trust", "communication"] }));
  const screen = await render(React.createElement(DiscoveryScreen, p));
  expect(
    screen.getByRole("button", { name: "Rebuild trust", selected: true }),
  ).toBeTruthy();
  await fireEvent.press(screen.getByRole("button", { name: "Clear all" }));
  expect(
    screen.getByRole("button", { name: "Rebuild trust", selected: false }),
  ).toBeTruthy();
  await fireEvent.press(
    screen.getByRole("button", { name: "Save preferences and continue" }),
  );
  expect(p.dispatch).toHaveBeenCalledWith({
    type: "setDiscovery",
    keys: [],
  });
  expect(screen.getByText("A situation to consider")).toBeTruthy();
  await screen.unmount();
});

it("retains an edited topic draft and error after a failed save", async () => {
  const dispatch = jest
    .fn()
    .mockResolvedValueOnce(false)
    .mockResolvedValueOnce(true);
  const p = { ...props(fixture()), dispatch };
  const screen = await render(React.createElement(DiscoveryScreen, p));
  await fireEvent.press(screen.getByRole("button", { name: "Rebuild trust" }));
  const save = screen.getByRole("button", {
    name: "Save preferences and continue",
  });
  await fireEvent.press(save);
  await waitFor(() =>
    expect(
      screen.getByText("The change could not be saved. Please try again."),
    ).toBeTruthy(),
  );
  expect(screen.getByText("What would you like to improve?")).toBeTruthy();
  expect(
    screen.getByRole("button", { name: "Rebuild trust", selected: true }),
  ).toBeTruthy();
  await fireEvent.press(
    screen.getByRole("button", { name: "Save preferences and continue" }),
  );
  await waitFor(() =>
    expect(screen.getByText("A situation to consider")).toBeTruthy(),
  );
  expect(dispatch).toHaveBeenCalledTimes(2);
  await screen.unmount();
});

it("shows eligible private suggestions without adding their cues during a contact pause", async () => {
  const practice = PRACTICES.find((item) => item.id === "reliable.02")!;
  const p = props(
    fixture({
      pauses: {
        contact: { scope: "contact", startedAt: 1, endsAt: null },
      },
    }),
  );
  const screen = await render(React.createElement(DiscoveryScreen, p));
  await fireEvent.press(screen.getByRole("button", { name: "Continue" }));
  await fireEvent.press(
    screen.getByRole("button", {
      name: "I forget things I promised to do.",
    }),
  );
  await fireEvent.press(
    screen.getByRole("button", { name: "See suggestions" }),
  );
  expect(screen.getByText(practice.label)).toBeTruthy();
  expect(screen.queryByText(practice.todayReminder)).toBeNull();
  expect(
    screen.getAllByRole("button", { name: /View alternative/ }).length,
  ).toBeLessThanOrEqual(2);
  await screen.unmount();
});

it("does not save a topic draft when Browse is opened from the topic step", async () => {
  const p = props(fixture());
  const screen = await render(React.createElement(DiscoveryScreen, p));
  await fireEvent.press(
    screen.getByRole("button", { name: "Feel more connected" }),
  );
  await fireEvent.press(
    screen.getByRole("button", { name: "Browse all practices" }),
  );
  expect(p.navigate).toHaveBeenCalledWith("catalog");
  expect(p.dispatch).not.toHaveBeenCalled();
  expect(screen.getByText("What would you like to improve?")).toBeTruthy();
  expect(
    screen.getByRole("button", {
      name: "Feel more connected",
      selected: true,
    }),
  ).toBeTruthy();
  await screen.unmount();
});

it("starts a free slot with one deliberate press", async () => {
  const p = {
    ...props(fixture({ setupComplete: false }), PRACTICES[0].id),
    setupDiscovery: ["trust" as const],
  };
  const screen = await render(React.createElement(PracticeDetailScreen, p));
  await fireEvent.press(
    screen.getByRole("button", { name: "Start this practice" }),
  );
  expect(p.dispatch).toHaveBeenCalledWith({
    type: "setPractices",
    ids: [PRACTICES[0].id],
    confirmed: false,
    expectedActiveIds: [],
    discovery: ["trust"],
  });
  await screen.unmount();
});

it("allows skipping setup without writing a practice or requesting permissions", async () => {
  const p = props(fixture({ setupComplete: false }));
  const screen = await render(React.createElement(SetupPreferencesScreen, p));
  await fireEvent.press(screen.getByRole("button", { name: "Skip to Today" }));
  expect(p.dispatch).toHaveBeenCalledTimes(1);
  expect(p.dispatch).toHaveBeenCalledWith({ type: "completeSetup" });
  expect(p.navigate).toHaveBeenCalledWith("today");
  await screen.unmount();
});

it("keeps contact and full pause endings independent", async () => {
  const p = props(
    fixture({
      pauses: {
        contact: { scope: "contact", startedAt: 1, endsAt: null },
        full: { scope: "full", startedAt: 1, endsAt: null },
      },
    }),
  );
  const screen = await render(React.createElement(PauseScreen, p));
  await fireEvent.press(screen.getByRole("button", { name: "End full pause" }));
  expect(p.dispatch).toHaveBeenCalledWith({ type: "endPause", scope: "full" });
  expect(p.dispatch).toHaveBeenCalledTimes(1);
  await screen.unmount();
});

it("keeps a stale-day practice cue hidden until state is refreshed", async () => {
  const p = props(
    fixture({ calendarDay: "2000-01-01", activeIds: [PRACTICES[0].id] }),
  );
  const screen = await render(React.createElement(TodayScreen, p));
  expect(screen.queryByText(PRACTICES[0].todayReminder)).toBeNull();
  expect(
    screen.getByText(
      "Updating your day. Your practices remain available to manage.",
    ),
  ).toBeTruthy();
  await screen.unmount();
});
