import { renderRouter, fireEvent, waitFor } from "expo-router/testing-library";
import { router } from "expo-router";
import { act } from "@testing-library/react-native";
import { Alert } from "react-native";
import { readM1State, applyM1Command } from "../../storage/m1Repository";
import {
  createPlan,
  readPlanDay,
  readTodayPlans,
  readPlanOccurrence,
  recordPlanOutcome,
} from "../../storage/planRepository";
import type { PlanItem } from "../../features/plans/types";
import { localClock } from "../../features/today/rules";
import { addPlanDays } from "../../features/plans/rules";
import { formatDay } from "../../screens/plans/planPresentation";
import { PRACTICES } from "../../features/practices/catalog";
import type { M1State } from "../../features/practices/types";
import {
  applyJournalCommand,
  journalNeighbors,
  listJournalSummaries,
  readJournal,
  reserveJournalOffer,
} from "../../storage/journalRepository";
import type { JournalDay } from "../../features/journal/types";
import { answerSnapshot } from "../../features/journal/guidance";

jest.mock("../../storage/m1Repository", () => ({
  readM1State: jest.fn(),
  applyM1Command: jest.fn(),
}));

jest.mock("../../storage/planRepository", () => ({
  readPlanDay: jest.fn(),
  readTodayPlans: jest.fn(),
  readPlanOccurrence: jest.fn(),
  createPlan: jest.fn(),
  editPlan: jest.fn(),
  recordPlanOutcome: jest.fn(),
}));

jest.mock("../../storage/journalRepository", () => ({
  applyJournalCommand: jest.fn(),
  readJournal: jest.fn(),
  listJournalSummaries: jest.fn(),
  listJournalDays: jest.fn(),
  journalNeighbors: jest.fn(),
  reserveJournalOffer: jest.fn(),
}));

jest.mock("expo-crypto", () => ({
  randomUUID: () => "00000000-0000-4000-8000-000000000002",
}));

jest.mock(
  "react-native-safe-area-context",
  () =>
    jest.requireActual<{ default: unknown }>(
      "react-native-safe-area-context/jest/mock",
    ).default,
);

// Replace the native tab bar with Expo Router's JS tabs in the host renderer.
// Route names and labels still come from the actual NativeTabs layout.
jest.mock("expo-router/native-tabs", () => {
  const React = jest.requireActual<typeof import("react")>("react");
  const { Tabs } =
    jest.requireActual<typeof import("expo-router")>("expo-router");
  const Label = () => null;
  const Icon = () => null;
  const Trigger = Object.assign(() => null, { Label, Icon });
  function NativeTabs({ children }: { children: React.ReactNode }) {
    const screens = React.Children.map(children, (child) => {
      if (
        !React.isValidElement<{ name: string; children: React.ReactNode }>(
          child,
        )
      )
        return null;
      const label = React.Children.toArray(child.props.children).find(
        (item) => React.isValidElement(item) && item.type === Label,
      ) as React.ReactElement<{ children: string }> | undefined;
      return React.createElement(Tabs.Screen, {
        name: child.props.name,
        options: {
          title: label?.props.children,
          tabBarLabel: label?.props.children,
        },
      });
    });
    return React.createElement(
      Tabs,
      {
        // NativeTabs defaults to initialRoute, while JS Tabs defaults to firstRoute.
        backBehavior: "initialRoute",
        screenOptions: { headerShown: false },
      },
      screens,
    );
  }
  return { NativeTabs: Object.assign(NativeTabs, { Trigger }) };
});

function state(setupComplete: boolean): M1State {
  return {
    calendarDay: localClock(new Date()).day,
    setupComplete,
    discovery: [],
    activeIds: [],
    savedIds: [],
    contexts: {},
    pauses: {},
    dayChoice: null,
  };
}

// In-memory synthetic journal for route tests. Storage behavior is covered by
// the repository suite. Each test gets its own isolated set of dated entries.
function installJournalFixtures(initial: JournalDay[] = []) {
  const entries = new Map(initial.map((entry) => [entry.day, entry]));
  jest
    .mocked(readJournal)
    .mockReset()
    .mockImplementation(async (day) => entries.get(day) ?? null);
  jest
    .mocked(listJournalSummaries)
    .mockReset()
    .mockImplementation(async (options) =>
      [...entries.values()]
        .filter((entry) => options?.includeArchived || !entry.archived)
        .map(({ day, archived }) => ({ day, archived }))
        .sort((a, b) => b.day.localeCompare(a.day)),
    );
  jest
    .mocked(journalNeighbors)
    .mockReset()
    .mockImplementation(async (day) => {
      const days = [...entries.values()]
        .filter((entry) => !entry.archived)
        .map((entry) => entry.day)
        .sort();
      return {
        previous: days.filter((value) => value < day).at(-1) ?? null,
        next: days.find((value) => value > day) ?? null,
      };
    });
  jest.mocked(reserveJournalOffer).mockReset().mockResolvedValue(false);
  jest
    .mocked(applyJournalCommand)
    .mockReset()
    .mockImplementation(async (command) => {
      const prior = entries.get(command.day);
      const now = Date.now();
      let entry: JournalDay;
      if (command.type === "appendText") {
        entry = {
          id: prior?.id ?? "synthetic-journal-" + command.day,
          day: command.day,
          zone: command.zone,
          revision: (prior?.revision ?? 1) + 1,
          archived: false,
          lastWritingAt: now,
          blocks: [
            ...(prior?.blocks ?? []),
            {
              id: command.blockId,
              kind: "text",
              text: command.text,
              position: prior?.blocks.length ?? 0,
              revision: 1,
              createdAt: now,
              updatedAt: now,
            },
          ],
        };
      } else if (command.type === "updateText" && prior) {
        entry = {
          ...prior,
          revision: prior.revision + 1,
          lastWritingAt: now,
          blocks: prior.blocks.map((block) =>
            block.id === command.blockId && block.kind === "text"
              ? {
                  ...block,
                  text: command.text,
                  revision: block.revision + 1,
                  updatedAt: now,
                }
              : block,
          ),
        };
      } else {
        throw new Error(
          "Unexpected synthetic journal command: " + command.type,
        );
      }
      entries.set(command.day, entry);
      return entry;
    });
  return entries;
}

function savedJournal(day: string, text: string): JournalDay {
  return {
    id: "synthetic-journal-" + day,
    day,
    zone: "UTC",
    revision: 2,
    archived: false,
    lastWritingAt: Date.now(),
    blocks: [
      {
        id: "synthetic-block-" + day,
        kind: "text",
        text,
        position: 0,
        revision: 1,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      },
    ],
  };
}

beforeEach(() => {
  installJournalFixtures();
  jest.mocked(readM1State).mockReset();
  jest.mocked(applyM1Command).mockReset();
  jest.mocked(readPlanDay).mockReset();
  jest.mocked(readPlanDay).mockResolvedValue({
    items: [],
    later: [],
    earlierOpen: [],
    routines: [],
  });
  jest.mocked(readTodayPlans).mockReset();
  jest.mocked(readTodayPlans).mockResolvedValue({ items: [], earlierOpen: [] });
  jest.mocked(createPlan).mockReset();
  jest.mocked(createPlan).mockImplementation(async (draft) => ({
    ...draft,
    planId: "synthetic-plan",
    creationOrder: 1,
    ref: "synthetic-occurrence",
    sourceDay: draft.day,
    revision: 1,
    outcome: null,
  }));
  jest.mocked(readPlanOccurrence).mockReset();
  jest.mocked(recordPlanOutcome).mockReset();
});

afterEach(() => {
  jest.useRealTimers();
});

async function press(
  app: Awaited<ReturnType<typeof renderRouter>>,
  name: string,
) {
  await fireEvent.press(app.getByRole("button", { name }));
}

async function expectPath(
  app: Awaited<ReturnType<typeof renderRouter>>,
  path: string,
) {
  await waitFor(() => expect(app.getPathname()).toBe(path));
}

it("opens Welcome on a clean install and skips to Today", async () => {
  jest.mocked(readM1State).mockResolvedValue(state(false));
  jest.mocked(applyM1Command).mockResolvedValue(state(true));
  const app = await renderRouter("./src/app");
  await expectPath(app, "/welcome");
  await press(app, "Skip to Today");
  await expectPath(app, "/today");
  expect(applyM1Command).toHaveBeenCalledWith({ type: "completeSetup" });
  await app.unmount();
});

it("guards direct main links before setup", async () => {
  jest.mocked(readM1State).mockResolvedValue(state(false));
  const app = await renderRouter("./src/app", { initialUrl: "/help" });
  await expectPath(app, "/welcome");
  expect(app.queryByText("Take a pause")).toBeNull();
  await app.unmount();
});

it("guards direct setup links after setup", async () => {
  jest.mocked(readM1State).mockResolvedValue(state(true));
  const app = await renderRouter("./src/app", { initialUrl: "/welcome" });
  await expectPath(app, "/today");
  expect(app.queryByText("Welcome to Mend")).toBeNull();
  await app.unmount();
});

it.each(["/today", "/plans", "/notes"])(
  "returns from Add and Help to %s",
  async (origin) => {
    jest.mocked(readM1State).mockResolvedValue(state(true));
    const app = await renderRouter("./src/app", { initialUrl: origin });
    await expectPath(app, origin);
    await press(app, "Add");
    await expectPath(app, "/add");
    await press(app, "Cancel");
    await expectPath(app, origin);
    await press(app, "Help");
    await expectPath(app, "/help");
    await press(app, "Back");
    await expectPath(app, origin);
    await app.unmount();
  },
);

it("saves a plan from Add and returns to the originating tab", async () => {
  jest.mocked(readM1State).mockResolvedValue(state(true));
  const app = await renderRouter("./src/app", { initialUrl: "/notes" });
  await expectPath(app, "/notes");
  await press(app, "Add");
  await press(app, "Plan something");
  await expectPath(app, "/capture/plan");
  await fireEvent.changeText(
    app.getByLabelText("Plan title"),
    "Bring the library book",
  );
  await press(app, "Save plan");
  await expectPath(app, "/notes");
  expect(createPlan).toHaveBeenCalledTimes(1);
  expect(jest.mocked(createPlan).mock.calls[0][0]).toMatchObject({
    title: "Bring the library book",
  });
  await app.unmount();
});

it("guards a dirty plan when navigation tries to remove the editor", async () => {
  jest.mocked(readM1State).mockResolvedValue(state(true));
  const alert = jest.spyOn(Alert, "alert").mockImplementation(() => {});
  const app = await renderRouter("./src/app", { initialUrl: "/today" });
  try {
    await expectPath(app, "/today");
    await press(app, "Add");
    await press(app, "Plan something");
    await expectPath(app, "/capture/plan");
    await fireEvent.changeText(
      app.getByLabelText("Plan title"),
      "Unsaved plan",
    );
    await act(async () => router.back());
    await waitFor(() => expect(alert).toHaveBeenCalled());
    await expectPath(app, "/capture/plan");
    const buttons = alert.mock.calls[0][2];
    const discard = buttons?.find(
      (button) => button.text === "Discard changes",
    );
    expect(discard?.onPress).toBeDefined();
    await act(async () => discard?.onPress?.());
    await expectPath(app, "/today");
    expect(createPlan).not.toHaveBeenCalled();
  } finally {
    await app.unmount();
    alert.mockRestore();
  }
});

it("shares today's journal between Today and Notes and preserves the origin", async () => {
  jest.mocked(readM1State).mockResolvedValue(state(true));
  const today = localClock(new Date()).day;
  const entries = installJournalFixtures();
  const app = await renderRouter("./src/app", { initialUrl: "/today" });
  try {
    await expectPath(app, "/today");
    await press(app, "Today’s journal");
    await expectPath(app, "/journal/" + today);
    await waitFor(() =>
      expect(app.getByLabelText("Journal writing")).toBeTruthy(),
    );
    expect(applyJournalCommand).not.toHaveBeenCalled();
    await fireEvent.changeText(
      app.getByLabelText("Journal writing"),
      "A fictional first line.",
    );
    await press(app, "Done");
    await expectPath(app, "/today");
    expect(entries.get(today)?.blocks[0]).toMatchObject({
      text: "A fictional first line.",
    });

    await act(async () => router.navigate("/notes"));
    await expectPath(app, "/notes");
    await press(app, "Journal");
    await press(app, "Today’s journal");
    await expectPath(app, "/journal/" + today);
    await waitFor(() =>
      expect(app.getByLabelText("Journal writing").props.value).toBe(
        "A fictional first line.",
      ),
    );
    await fireEvent.changeText(
      app.getByLabelText("Journal writing"),
      "A fictional revised line.",
    );
    await press(app, "Back");
    await expectPath(app, "/notes");
    expect(entries.size).toBe(1);
    expect(entries.get(today)?.blocks[0]).toMatchObject({
      text: "A fictional revised line.",
    });
    expect(
      jest
        .mocked(applyJournalCommand)
        .mock.calls.map(([command]) => [command.type, command.day]),
    ).toEqual([
      ["appendText", today],
      ["updateText", today],
    ]);
  } finally {
    await app.unmount();
  }
});

it("reads a saved past day, edits its original date and returns to Notes", async () => {
  jest.mocked(readM1State).mockResolvedValue(state(true));
  const today = localClock(new Date()).day;
  const past = addPlanDays(today, -2);
  const entries = installJournalFixtures([
    savedJournal(past, "A fictional earlier entry."),
  ]);
  const app = await renderRouter("./src/app", { initialUrl: "/notes" });
  try {
    await expectPath(app, "/notes");
    await press(app, "Journal");
    const pastLabel = new Date(past + "T12:00:00").toLocaleDateString(
      undefined,
      {
        weekday: "long",
        month: "long",
        day: "numeric",
        year: "numeric",
      },
    );
    await press(app, pastLabel);
    await expectPath(app, "/journal/" + past);
    await waitFor(() =>
      expect(app.getByText("A fictional earlier entry.")).toBeTruthy(),
    );
    expect(app.queryByLabelText("Journal writing")).toBeNull();
    expect(app.queryByRole("button", { name: "Quick check-in" })).toBeNull();
    await press(app, "Edit");
    await fireEvent.changeText(
      app.getByLabelText("Journal writing"),
      "A corrected earlier entry.",
    );
    await press(app, "Done");
    await expectPath(app, "/journal/" + past);
    await waitFor(() =>
      expect(app.getByText("A corrected earlier entry.")).toBeTruthy(),
    );
    expect(app.queryByLabelText("Journal writing")).toBeNull();
    await press(app, "Back");
    await expectPath(app, "/notes");
    expect(entries.has(today)).toBe(false);
    expect(entries.get(past)?.blocks[0]).toMatchObject({
      text: "A corrected earlier entry.",
    });
    expect(jest.mocked(applyJournalCommand).mock.calls[0][0]).toMatchObject({
      type: "updateText",
      day: past,
    });
  } finally {
    await app.unmount();
  }
});

it("edits an earlier passage beside an inline check-in without changing other writing", async () => {
  jest.mocked(readM1State).mockResolvedValue(state(true));
  const today = localClock(new Date()).day;
  const practice = PRACTICES.find((item) => item.id === "decisions.01")!;
  const answer = answerSnapshot(
    practice,
    practice.checkIn.options[0].key,
    today,
    today,
  )!;
  const entry = savedJournal(today, "An earlier fictional passage.");
  const time = Date.now();
  entry.blocks.push(
    {
      id: "synthetic-answer",
      kind: "answer",
      answer,
      answeredAt: time,
      position: 1,
      revision: 1,
      createdAt: time,
      updatedAt: time,
    },
    {
      id: "synthetic-later-text",
      kind: "text",
      text: "A later fictional passage.",
      position: 2,
      revision: 1,
      createdAt: time,
      updatedAt: time,
    },
  );
  const entries = installJournalFixtures([entry]);
  const app = await renderRouter("./src/app", { initialUrl: "/today" });
  try {
    await press(app, "Today’s journal");
    await expectPath(app, "/journal/" + today);
    await waitFor(() => expect(app.getByText(answer.question)).toBeTruthy());
    expect(app.getByText(answer.answerLabel)).toBeTruthy();
    expect(app.getAllByLabelText("Journal writing")).toHaveLength(1);
    expect(app.getByLabelText("Journal writing").props.value).toBe(
      "A later fictional passage.",
    );
    await press(app, "Edit journal passage 1");
    expect(app.getAllByLabelText("Journal writing")).toHaveLength(1);
    expect(app.getByLabelText("Journal writing").props.value).toBe(
      "An earlier fictional passage.",
    );
    await fireEvent.changeText(
      app.getByLabelText("Journal writing"),
      "An edited fictional passage.",
    );
    await press(app, "Edit answer for " + practice.label);
    await waitFor(() =>
      expect(app.getByText("Practice check-in")).toBeTruthy(),
    );
    expect(app.getByText(answer.question)).toBeTruthy();
    await press(app, "Close");
    await press(app, "Done");
    await expectPath(app, "/today");
    expect(entries.get(today)?.blocks).toMatchObject([
      { kind: "text", text: "An edited fictional passage." },
      { kind: "answer", answer },
      { kind: "text", text: "A later fictional passage." },
    ]);
  } finally {
    await app.unmount();
  }
});

it("continues writing after an inline check-in on the same journal date", async () => {
  jest.mocked(readM1State).mockResolvedValue(state(true));
  const today = localClock(new Date()).day;
  const practice = PRACTICES.find((item) => item.id === "decisions.01")!;
  const answer = answerSnapshot(
    practice,
    practice.checkIn.options[0].key,
    today,
    today,
  )!;
  const entry = savedJournal(today, "A fictional opening.");
  const time = Date.now();
  entry.blocks.push({
    id: "synthetic-answer",
    kind: "answer",
    answer,
    answeredAt: time,
    position: 1,
    revision: 1,
    createdAt: time,
    updatedAt: time,
  });
  const entries = installJournalFixtures([entry]);
  const app = await renderRouter("./src/app", { initialUrl: "/today" });
  try {
    await press(app, "Today’s journal");
    await expectPath(app, "/journal/" + today);
    await waitFor(() => expect(app.getByText(answer.question)).toBeTruthy());
    expect(app.getAllByLabelText("Journal writing")).toHaveLength(1);
    await fireEvent.changeText(
      app.getByLabelText("Journal writing"),
      "A fictional continuation.",
    );
    await press(app, "Done");
    await expectPath(app, "/today");
    expect(jest.mocked(applyJournalCommand).mock.calls[0][0]).toMatchObject({
      type: "appendText",
      day: today,
      afterBlockId: "synthetic-answer",
      text: "A fictional continuation.",
    });
    expect(entries.get(today)?.blocks).toMatchObject([
      { kind: "text", text: "A fictional opening." },
      { kind: "answer", answer },
      { kind: "text", text: "A fictional continuation." },
    ]);
  } finally {
    await app.unmount();
  }
});

it("skips empty dates in journal history and returns to the original screen", async () => {
  jest.mocked(readM1State).mockResolvedValue(state(true));
  const today = localClock(new Date()).day;
  const recent = addPlanDays(today, -2);
  const earlier = addPlanDays(today, -5);
  installJournalFixtures([
    savedJournal(today, "A fictional current entry."),
    savedJournal(recent, "A fictional recent entry."),
    savedJournal(earlier, "A fictional older entry."),
  ]);
  const app = await renderRouter("./src/app", { initialUrl: "/today" });
  try {
    await press(app, "Today’s journal");
    await expectPath(app, "/journal/" + today);
    await waitFor(() =>
      expect(app.getByRole("button", { name: "Previous day" })).toBeTruthy(),
    );
    await press(app, "Previous day");
    await expectPath(app, "/journal/" + recent);
    await waitFor(() =>
      expect(app.getByText("A fictional recent entry.")).toBeTruthy(),
    );
    await press(app, "Previous day");
    await expectPath(app, "/journal/" + earlier);
    await waitFor(() =>
      expect(app.getByText("A fictional older entry.")).toBeTruthy(),
    );
    expect(
      app.getByRole("button", { name: "Previous day" }).props.accessibilityState
        .disabled,
    ).toBe(true);
    await press(app, "Next day");
    await expectPath(app, "/journal/" + recent);
    await waitFor(() =>
      expect(app.getByText("A fictional recent entry.")).toBeTruthy(),
    );
    await press(app, "Back");
    await expectPath(app, "/today");
    expect(applyJournalCommand).not.toHaveBeenCalled();
  } finally {
    await app.unmount();
  }
});

it("keeps the journal draft on a failed leave and retries the same write", async () => {
  jest.mocked(readM1State).mockResolvedValue(state(true));
  const today = localClock(new Date()).day;
  const entries = installJournalFixtures();
  jest
    .mocked(applyJournalCommand)
    .mockRejectedValueOnce(new Error("Synthetic failure"));
  const app = await renderRouter("./src/app", { initialUrl: "/today" });
  try {
    await expectPath(app, "/today");
    await press(app, "Today’s journal");
    await expectPath(app, "/journal/" + today);
    await waitFor(() =>
      expect(app.getByLabelText("Journal writing")).toBeTruthy(),
    );
    await fireEvent.changeText(
      app.getByLabelText("Journal writing"),
      "A draft to keep.",
    );
    await act(async () => router.back());
    await waitFor(() => expect(app.getByText("Could not save")).toBeTruthy());
    await expectPath(app, "/journal/" + today);
    expect(entries.size).toBe(0);
    await press(app, "Stay");
    expect(app.getByLabelText("Journal writing").props.value).toBe(
      "A draft to keep.",
    );
    await press(app, "Done");
    await waitFor(() => expect(app.getByText("Could not save")).toBeTruthy());
    await press(app, "Retry");
    await expectPath(app, "/today");
    const calls = jest.mocked(applyJournalCommand).mock.calls;
    expect(calls).toHaveLength(2);
    expect(calls[1][0]).toEqual(calls[0][0]);
    expect(entries.get(today)?.blocks[0]).toMatchObject({
      text: "A draft to keep.",
    });
  } finally {
    await app.unmount();
  }
});

it("opens a plan from Plans, records its occurrence and returns to Plans", async () => {
  jest.mocked(readM1State).mockResolvedValue(state(true));
  const day = localClock(new Date()).day;
  const planId = "00000000-0000-4000-8000-000000000001";
  const ref = planId + "~" + day;
  let item: PlanItem = {
    planId,
    creationOrder: 1,
    ref,
    sourceDay: day,
    revision: 7,
    title: "Read the handout",
    day,
    time: null,
    weekdays: [],
    promise: false,
    reminderTime: null,
    outcome: null,
  };
  jest.mocked(readPlanDay).mockImplementation(async () => ({
    items: [item],
    later: [],
    earlierOpen: [],
    routines: [],
  }));
  jest.mocked(readPlanOccurrence).mockImplementation(async () => item);
  jest.mocked(recordPlanOutcome).mockImplementation(async () => {
    item = { ...item, outcome: "kept", revision: 8 };
    return item;
  });
  const app = await renderRouter("./src/app", { initialUrl: "/plans" });
  try {
    await expectPath(app, "/plans");
    await waitFor(() =>
      expect(
        app.getByRole("button", { name: "Read the handout" }),
      ).toBeTruthy(),
    );
    await press(app, "Read the handout");
    await expectPath(app, "/plan/" + ref);
    expect(JSON.stringify(app.getSearchParams())).not.toContain(item.title);
    await press(app, "Mark kept");
    await waitFor(() => expect(app.getByText("Outcome: Kept")).toBeTruthy());
    expect(recordPlanOutcome).toHaveBeenCalledWith(
      ref,
      "kept",
      7,
      "00000000-0000-4000-8000-000000000002",
    );
    await press(app, "Back");
    await expectPath(app, "/plans");
  } finally {
    await app.unmount();
  }
});

it("opens the same date from Today again after Plans was left on another date", async () => {
  jest.mocked(readM1State).mockResolvedValue(state(true));
  const day = localClock(new Date()).day;
  const items: PlanItem[] = Array.from({ length: 4 }, (_, index) => ({
    planId: "synthetic-" + index,
    ref: "synthetic-" + index + "~" + day,
    sourceDay: day,
    day,
    time: 0,
    title: "Synthetic plan " + (index + 1),
    weekdays: [],
    promise: index < 2,
    reminderTime: null,
    creationOrder: index + 1,
    revision: 1,
    outcome: null,
  }));
  jest.mocked(readTodayPlans).mockResolvedValue({ items, earlierOpen: [] });
  const app = await renderRouter("./src/app", { initialUrl: "/today" });
  try {
    await expectPath(app, "/today");
    await waitFor(() =>
      expect(
        app.getByRole("button", { name: /View all 4 plans/ }),
      ).toBeTruthy(),
    );
    await press(app, "View all 4 plans ›");
    await expectPath(app, "/plans");
    expect(app.getSearchParams()).toMatchObject({ day });
    await waitFor(() => expect(readPlanDay).toHaveBeenCalledWith(day));
    await press(app, "Next day");
    const tomorrow = addPlanDays(day, 1);
    await waitFor(() => expect(readPlanDay).toHaveBeenCalledWith(tomorrow));
    expect(app.getByText(formatDay(tomorrow))).toBeTruthy();

    // Switch tabs without unmounting the Plans screen.
    await act(async () => router.navigate("/today"));
    await expectPath(app, "/today");
    await press(app, "View all 4 plans ›");
    await expectPath(app, "/plans");
    expect(app.getSearchParams()).toMatchObject({ day });
    await waitFor(() =>
      expect(app.getByText("Today, " + formatDay(day))).toBeTruthy(),
    );
    expect(app.queryByText(formatDay(tomorrow))).toBeNull();
  } finally {
    await app.unmount();
  }
});

it.each(["/today", "/plans", "/notes"])(
  "opens a plan editor from Add and returns to %s on cancel",
  async (origin) => {
    jest.mocked(readM1State).mockResolvedValue(state(true));
    const app = await renderRouter("./src/app", { initialUrl: origin });
    await expectPath(app, origin);
    await press(app, "Add");
    await expectPath(app, "/add");
    await press(app, "Plan something");
    await expectPath(app, "/capture/plan");
    await press(app, "Cancel");
    await expectPath(app, origin);
    await app.unmount();
  },
);

it("opens a catalog detail and returns to the catalog during setup", async () => {
  jest.mocked(readM1State).mockResolvedValue(state(false));
  const app = await renderRouter("./src/app");
  await expectPath(app, "/welcome");
  await press(app, "Browse all practices");
  await expectPath(app, "/setup/catalog");
  const practice = PRACTICES[0];
  await press(app, practice.label);
  await expectPath(app, "/setup/detail");
  expect(app.getSearchParams()).toMatchObject({ id: practice.id });
  await press(app, "Back");
  await expectPath(app, "/setup/catalog");
  await app.unmount();
});

it("shows a safe fallback for an invalid screen and a direct detail without history", async () => {
  jest.mocked(readM1State).mockResolvedValue(state(true));
  const app = await renderRouter("./src/app", {
    initialUrl: "/unknown-screen",
  });
  await expectPath(app, "/unknown-screen");
  expect(app.getByText("Page unavailable")).toBeTruthy();
  await press(app, "Back");
  await expectPath(app, "/today");
  await app.unmount();
  const detail = await renderRouter("./src/app", {
    initialUrl: "/detail?id=missing",
  });
  await expectPath(detail, "/detail");
  expect(detail.getByText("Practice unavailable")).toBeTruthy();
  await press(detail, "Back");
  await expectPath(detail, "/today");
  await detail.unmount();
});
