import React from "react";
import { fireEvent, render, waitFor } from "@testing-library/react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { PRACTICES } from "../../features/practices/catalog";
import { M1Command, M1State } from "../../features/practices/types";
import { localClock } from "../../features/today/rules";
import { M1ScreenProps } from "../M1Shared";
import { PracticesScreen } from "../PracticeScreens";

const metrics = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 24, right: 0, bottom: 24, left: 0 },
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
  dispatch: M1ScreenProps["dispatch"] = jest.fn(async () => true),
): M1ScreenProps {
  return {
    state,
    dispatch,
    navigate: jest.fn(),
    back: jest.fn(),
  };
}

async function renderPractices(p: M1ScreenProps) {
  return await render(
    React.createElement(
      SafeAreaProvider,
      { initialMetrics: metrics },
      React.createElement(PracticesScreen, p),
    ),
  );
}

it("keeps main, additional, discovery, and saved practices in the planned order", async () => {
  const [main, additional, another, saved] = PRACTICES;
  const p = props(
    fixture({
      activeIds: [main.id, additional.id, another.id],
      savedIds: [saved.id],
    }),
  );
  const screen = await renderPractices({ ...p, hasRouteHeader: true });

  expect(screen.queryByRole("header", { name: "My practices" })).toBeNull();
  expect(screen.getByText("Practicing now")).toBeTruthy();
  expect(screen.getByText(main.todayReminder)).toBeTruthy();
  expect(screen.getByRole("button", { name: "View practice" })).toBeTruthy();
  expect(
    screen.getByRole("button", { name: `View ${additional.label}` }),
  ).toBeTruthy();
  expect(
    screen.getByRole("button", { name: `Manage ${additional.label}` }),
  ).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Add a practice" })).toBeNull();
  expect(
    screen.getByRole("button", { name: "Personalize suggestions" }),
  ).toBeTruthy();
  expect(
    screen.getByRole("button", { name: "Browse all practices" }),
  ).toBeTruthy();
  expect(screen.getByRole("button", { name: saved.label })).toBeTruthy();

  const serialized = JSON.stringify(screen.toJSON());
  expect(serialized.indexOf("Personalize suggestions")).toBeLessThan(
    serialized.indexOf("Saved for later"),
  );
  await fireEvent.press(
    screen.getByRole("button", { name: `View ${additional.label}` }),
  );
  expect(p.navigate).toHaveBeenCalledWith("detail", {
    id: additional.id,
    slot: 1,
  });
});

it("offers the empty discovery paths and adds only into an available slot", async () => {
  const p = props(fixture());
  const screen = await renderPractices(p);
  expect(screen.getByRole("button", { name: "Find a practice" })).toBeTruthy();
  expect(
    screen.getByRole("button", { name: "Browse all practices" }),
  ).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Add a practice" })).toBeNull();

  await screen.rerender(
    React.createElement(
      SafeAreaProvider,
      { initialMetrics: metrics },
      React.createElement(
        PracticesScreen,
        props(fixture({ activeIds: [PRACTICES[0].id] })),
      ),
    ),
  );
  expect(screen.getByRole("button", { name: "Add a practice" })).toBeTruthy();
});

it("confirms removal, keeps a failed write retryable, and sends expected active IDs", async () => {
  const [main, next] = PRACTICES;
  const dispatch = jest
    .fn<Promise<boolean>, [M1Command]>()
    .mockResolvedValueOnce(false)
    .mockResolvedValueOnce(true);
  const p = props(fixture({ activeIds: [main.id, next.id] }), dispatch);
  const screen = await renderPractices(p);

  await fireEvent.press(
    screen.getByRole("button", { name: `Manage ${main.label}` }),
  );
  await fireEvent.press(
    screen.getByRole("button", { name: "Remove from practicing" }),
  );
  expect(dispatch).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByRole("button", { name: "Cancel removal" }));
  expect(dispatch).not.toHaveBeenCalled();

  await fireEvent.press(
    screen.getByRole("button", { name: "Remove from practicing" }),
  );
  await fireEvent.press(
    screen.getByRole("button", { name: "Confirm removal" }),
  );
  await waitFor(() => expect(dispatch).toHaveBeenCalledTimes(1));
  expect(
    screen.getByText("The change could not be saved. Please try again."),
  ).toBeTruthy();
  expect(screen.getByRole("button", { name: "Confirm removal" })).toBeTruthy();

  await fireEvent.press(
    screen.getByRole("button", { name: "Confirm removal" }),
  );
  await waitFor(() => expect(dispatch).toHaveBeenCalledTimes(2));
  expect(dispatch).toHaveBeenLastCalledWith({
    type: "setPractices",
    ids: [next.id],
    confirmed: true,
    expectedActiveIds: [main.id, next.id],
  });
});

it("hides paused connection content while keeping its neutral management and saved state", async () => {
  const hiddenMain = PRACTICES.find(
    (practice) => practice.scope === "connection",
  );
  const hiddenSaved = PRACTICES.find(
    (practice) =>
      practice.scope === "connection" && practice.id !== hiddenMain?.id,
  );
  if (!hiddenMain || !hiddenSaved)
    throw new Error("Expected connection practices");
  const privateAdditional = PRACTICES.find(
    (practice) => practice.scope === "private",
  );
  if (!privateAdditional) throw new Error("Expected a private practice");
  const p = props(
    fixture({
      activeIds: [hiddenMain.id, privateAdditional.id],
      savedIds: [hiddenSaved.id],
      pauses: {
        contact: { scope: "contact", startedAt: 1, endsAt: null },
      },
    }),
  );
  const screen = await renderPractices(p);

  expect(screen.queryByText(hiddenMain.label)).toBeNull();
  expect(screen.queryByText(hiddenSaved.label)).toBeNull();
  expect(screen.queryByText(hiddenMain.todayReminder)).toBeNull();
  expect(
    screen.getByText("No saved practices to show right now."),
  ).toBeTruthy();
  await fireEvent.press(
    screen.getByRole("button", { name: "Manage practice" }),
  );
  expect(screen.getByText("Change practice")).toBeTruthy();
  expect(screen.getByText("Remove from practicing")).toBeTruthy();
  expect(screen.queryByText(hiddenMain.label)).toBeNull();
});
