import { renderRouter, fireEvent, waitFor } from "expo-router/testing-library";
import { router } from "expo-router";
import { act } from "@testing-library/react-native";
import { Alert } from "react-native";
import * as Crypto from "expo-crypto";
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
  applyCapacityCommand,
  applyJournalCommand,
  captureCapacityLog,
  journalNeighbors,
  listJournalSummaries,
  readCapacityEvents,
  readJournal,
  reserveJournalOffer,
} from "../../storage/journalRepository";
import type { CapacityEvent, JournalDay } from "../../features/journal/types";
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
  applyCapacityCommand: jest.fn(),
  applyJournalCommand: jest.fn(),
  captureCapacityLog: jest.fn(),
  readCapacityEvents: jest.fn(),
  readJournal: jest.fn(),
  listJournalSummaries: jest.fn(),
  listJournalDays: jest.fn(),
  journalNeighbors: jest.fn(),
  reserveJournalOffer: jest.fn(),
}));

jest.mock("expo-crypto", () => ({
  randomUUID: jest.fn(() => "00000000-0000-4000-8000-000000000002"),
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
  const hasContent = (entry: JournalDay) =>
    entry.capacityEvents.length > 0 ||
    entry.blocks.some(
      (block) =>
        block.kind === "answer" ||
        ((block.kind === "text" || block.kind === "prompt") &&
          !!block.text.trim()),
    );
  jest
    .mocked(readJournal)
    .mockReset()
    .mockImplementation(async (day) => entries.get(day) ?? null);
  jest
    .mocked(listJournalSummaries)
    .mockReset()
    .mockImplementation(async (options) =>
      [...entries.values()]
        .filter(
          (entry) =>
            hasContent(entry) && (options?.includeArchived || !entry.archived),
        )
        .map(({ day, archived }) => ({ day, archived }))
        .sort((a, b) => b.day.localeCompare(a.day)),
    );
  jest
    .mocked(journalNeighbors)
    .mockReset()
    .mockImplementation(async (day) => {
      const days = [...entries.values()]
        .filter((entry) => !entry.archived && hasContent(entry))
        .map((entry) => entry.day)
        .sort();
      return {
        previous: days.filter((value) => value < day).at(-1) ?? null,
        next: days.find((value) => value > day) ?? null,
      };
    });
  jest.mocked(reserveJournalOffer).mockReset().mockResolvedValue(false);
  jest
    .mocked(readCapacityEvents)
    .mockReset()
    .mockImplementation(async (day) => entries.get(day)?.capacityEvents ?? []);
  jest
    .mocked(captureCapacityLog)
    .mockReset()
    .mockImplementation((id, level) => {
      const now = new Date();
      const { day, zone, offsetMinutes } = localClock(now);
      return {
        id,
        type: "log",
        level,
        day,
        zone,
        offsetMinutes,
        recordedAt: now.getTime(),
      };
    });
  const receipts = new Map<string, string>();
  jest
    .mocked(applyCapacityCommand)
    .mockReset()
    .mockImplementation(async (command) => {
      let entry = entries.get(command.day);
      if (receipts.has(command.id)) {
        if (receipts.get(command.id) !== JSON.stringify(command))
          throw new Error("Intent already used");
        return {
          day: command.day,
          capacityEvents: entry?.capacityEvents ?? [],
        };
      }
      if (!entry && command.type === "log") {
        entry = {
          id: "synthetic-journal-" + command.day,
          day: command.day,
          zone: command.zone,
          revision: 1,
          archived: false,
          lastWritingAt: null,
          blocks: [],
          capacityEvents: [],
        };
      }
      if (!entry) throw new Error("Missing journal");
      let events: CapacityEvent[] = [...entry.capacityEvents];
      if (command.type === "log") {
        events.push({
          id: command.id,
          level: command.level,
          recordedAt: command.recordedAt,
          day: command.day,
          zone: command.zone,
          offsetMinutes: command.offsetMinutes,
          revision: 1,
        });
      } else {
        const event = events.find((item) => item.id === command.eventId);
        if (!event || event.revision !== command.expectedRevision)
          throw Object.assign(new Error("Journal changed"), {
            name: "JournalConflict",
          });
        events =
          command.type === "remove"
            ? events.filter((item) => item.id !== event.id)
            : events.map((item) =>
                item.id === event.id
                  ? {
                      ...item,
                      level: command.level,
                      revision: item.revision + 1,
                    }
                  : item,
              );
      }
      events.sort(
        (a, b) => a.recordedAt - b.recordedAt || a.id.localeCompare(b.id),
      );
      entry = {
        ...entry,
        revision: entry.revision + 1,
        capacityEvents: events,
      };
      entries.set(command.day, entry);
      receipts.set(command.id, JSON.stringify(command));
      return { day: command.day, capacityEvents: events };
    });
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
          capacityEvents: prior?.capacityEvents ?? [],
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
    capacityEvents: [],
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
  jest
    .mocked(Crypto.randomUUID)
    .mockReset()
    .mockReturnValue("00000000-0000-4000-8000-000000000002");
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

function useSequentialIds() {
  let count = 10;
  jest
    .mocked(Crypto.randomUUID)
    .mockImplementation(
      () =>
        ("00000000-0000-4000-8000-" +
          String(count++).padStart(12, "0")) as ReturnType<
          typeof Crypto.randomUUID
        >,
    );
}

function capacityOnlyJournal(day: string): JournalDay {
  const zone = localClock(new Date()).zone;
  return {
    id: "journal-" + day,
    day,
    zone,
    revision: 2,
    archived: false,
    lastWritingAt: null,
    blocks: [],
    capacityEvents: [
      {
        id: "event-" + day,
        level: "low",
        day,
        zone,
        offsetMinutes: new Date(day + "T12:00:00").getTimezoneOffset() * -1,
        recordedAt: new Date(day + "T12:00:00").getTime(),
        revision: 1,
      },
    ],
  };
}

it("logs from Today into the same journal and revisits capacity-only dates from Notes", async () => {
  const paused = {
    ...state(true),
    pauses: {
      contact: { scope: "contact" as const, startedAt: 1, endsAt: null },
    },
  };
  jest.mocked(readM1State).mockResolvedValue(paused);
  useSequentialIds();
  const today = localClock(new Date()).day;
  const past = addPlanDays(today, -3);
  const entries = installJournalFixtures([capacityOnlyJournal(past)]);
  const app = await renderRouter("./src/app", { initialUrl: "/today" });
  try {
    await expectPath(app, "/today");
    await press(app, "Low");
    await waitFor(() => expect(app.getByText("Saved to journal")).toBeTruthy());
    expect(entries.get(today)?.capacityEvents).toHaveLength(1);
    await press(app, "Today’s journal");
    await expectPath(app, "/journal/" + today);
    await waitFor(() =>
      expect(
        app.getByRole("button", { name: /Low, entry 1 of 1/ }),
      ).toBeTruthy(),
    );
    await press(app, "View list");
    await waitFor(() =>
      expect(app.getAllByText("My capacity")).toHaveLength(2),
    );
    await press(app, "Close");
    await press(app, "Back");
    await expectPath(app, "/today");
    await act(async () => router.navigate("/notes"));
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
      expect(
        app.getByRole("button", { name: /Low, entry 1 of 1/ }),
      ).toBeTruthy(),
    );
    expect(app.queryByRole("button", { name: "Log now" })).toBeNull();
    expect(app.queryByLabelText("Journal writing")).toBeNull();
    await fireEvent.press(
      app.getByRole("button", { name: /Low, entry 1 of 1/ }),
    );
    await press(app, "Edit this moment");
    await press(app, "Enough");
    await waitFor(() =>
      expect(entries.get(past)?.capacityEvents[0].level).toBe("enough"),
    );
    await fireEvent.press(
      app.getByRole("button", { name: /Enough, entry 1 of 1/ }),
    );
    await press(app, "Remove this moment");
    await waitFor(() => expect(entries.get(past)?.capacityEvents).toEqual([]));
    await press(app, "Done");
    await press(app, "Back");
    await expectPath(app, "/notes");
    await waitFor(() =>
      expect(app.queryByRole("button", { name: pastLabel })).toBeNull(),
    );
    expect(entries.get(today)?.capacityEvents).toHaveLength(1);
    expect(
      jest
        .mocked(applyCapacityCommand)
        .mock.calls.map(([command]) => command.type),
    ).toEqual(["log", "correct", "remove"]);
    expect(applyM1Command).not.toHaveBeenCalled();
  } finally {
    await app.unmount();
  }
});

it("retries the same Today capacity intent and Undo removes just that event", async () => {
  jest.mocked(readM1State).mockResolvedValue(state(true));
  useSequentialIds();
  const entries = installJournalFixtures();
  jest
    .mocked(applyCapacityCommand)
    .mockRejectedValueOnce(new Error("Synthetic failure"));
  const today = localClock(new Date()).day;
  const app = await renderRouter("./src/app", { initialUrl: "/today" });
  try {
    await expectPath(app, "/today");
    await press(app, "Enough");
    await waitFor(() =>
      expect(
        app.getByText("The change could not be saved. Try again or cancel."),
      ).toBeTruthy(),
    );
    expect(entries.has(today)).toBe(false);
    await press(app, "Retry");
    await waitFor(() => expect(app.getByText("Saved to journal")).toBeTruthy());
    const calls = jest.mocked(applyCapacityCommand).mock.calls;
    expect(calls[1][0]).toBe(calls[0][0]);
    const event = entries.get(today)!.capacityEvents[0];
    await press(app, "Undo last capacity entry");
    await waitFor(() => expect(entries.get(today)?.capacityEvents).toEqual([]));
    expect(jest.mocked(applyCapacityCommand).mock.calls[2][0]).toMatchObject({
      type: "remove",
      day: today,
      eventId: event.id,
      expectedRevision: event.revision,
    });
    expect(applyM1Command).not.toHaveBeenCalled();
  } finally {
    await app.unmount();
  }
});

it("keeps repeated capacity taps distinct and leaves both explicit pauses untouched", async () => {
  const paused = {
    ...state(true),
    pauses: {
      contact: { scope: "contact" as const, startedAt: 1, endsAt: null },
      full: { scope: "full" as const, startedAt: 2, endsAt: null },
    },
  };
  jest.mocked(readM1State).mockResolvedValue(paused);
  useSequentialIds();
  const today = localClock(new Date()).day;
  const entries = installJournalFixtures();
  const app = await renderRouter("./src/app", { initialUrl: "/today" });
  try {
    await expectPath(app, "/today");
    await press(app, "Low");
    await waitFor(() =>
      expect(entries.get(today)?.capacityEvents).toHaveLength(1),
    );
    const first = entries.get(today)!.capacityEvents[0];
    await press(app, "Low");
    await waitFor(() =>
      expect(entries.get(today)?.capacityEvents).toHaveLength(2),
    );
    const second = entries
      .get(today)!
      .capacityEvents.find((event) => event.id !== first.id)!;
    expect(second.level).toBe("low");
    await press(app, "Undo last capacity entry");
    await waitFor(() =>
      expect(entries.get(today)?.capacityEvents).toEqual([first]),
    );
    expect(jest.mocked(applyCapacityCommand).mock.calls[2][0]).toMatchObject({
      type: "remove",
      eventId: second.id,
      expectedRevision: second.revision,
      day: today,
    });
    expect(paused.pauses).toEqual({
      contact: { scope: "contact", startedAt: 1, endsAt: null },
      full: { scope: "full", startedAt: 2, endsAt: null },
    });
    expect(applyM1Command).not.toHaveBeenCalled();
  } finally {
    await app.unmount();
  }
});
