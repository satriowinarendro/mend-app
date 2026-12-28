// This host renders the actual screen components with disposable state.
// It has no database, credentials, device APIs, or network integrations.
import React, { useCallback, useState } from "react";
import { createRoot } from "react-dom/client";
import { Pressable, Text, View } from "react-native-web";
import {
  WelcomeScreen,
  TodayScreen,
  PauseScreen,
  PracticesScreen,
  CatalogScreen,
  PracticeDetailScreen,
  DiscoveryScreen,
} from "../../src/screens/M1Screens";
import { TabFrame } from "../../src/components/TabFrame";
import AddRoute from "../../src/app/(main)/add";
import { RouterProvider } from "./router";
import { PlansScreen } from "../../src/screens/plans/PlansScreen";
import { PlanEditor } from "../../src/screens/plans/PlanEditor";
import { PlanDetail } from "../../src/screens/plans/PlanDetail";
import { PRACTICES } from "../../src/features/practices/catalog";
import { localClock, safetyForState } from "../../src/features/today/rules";
import { colors, fonts } from "../../src/theme";
import { JournalScreen } from "../../src/screens/journal/JournalScreen";
import { JournalNotes } from "../../src/screens/journal/JournalNotes";
import { createJournalFixture } from "./journal-fixture";
import { createCapacityServices } from "./capacity-storage";

const query = new URLSearchParams(location.search);
const screen = query.get("screen") || "welcome";
const today = localClock(new Date()).day;
const now = new Date();

function offsetDay(day, offset) {
  const date = new Date(day + "T12:00:00");
  date.setDate(date.getDate() + offset);
  return localClock(date).day;
}

function examplePlan(ref, title, day, time, extra = {}) {
  return {
    ref,
    planId: ref,
    title,
    day,
    sourceDay: day,
    time,
    weekdays: [],
    promise: false,
    reminderTime: null,
    revision: 1,
    creationOrder: Number(ref.replace(/\D/g, "")) || 100,
    outcome: null,
    ...extra,
  };
}

const examplePlans = [
  examplePlan("p1", "Ask about the appointment", today, 1140, {
    promise: true,
  }),
  examplePlan("p2", "Prep tomorrow’s lunch", today, 1140, { promise: true }),
  examplePlan("p3", "Check the library hours", today, 1140),
  examplePlan("p4", "Water the plants", today, 1140),
  examplePlan("p5", "Choose a weekend walk", today, 1230),
  examplePlan("p6", "Send the draft", today, 900, { outcome: "kept" }),
  examplePlan("p7", "Write a thank-you note", today, null),
  examplePlan("p8", "Pick a book", null, null),
  examplePlan("p9", "Finish the outline", offsetDay(today, -1), 960, {
    promise: true,
  }),
  examplePlan("p10", "Review the week", offsetDay(today, 1), 600, {
    weekdays: [new Date(offsetDay(today, 1) + "T12:00:00").getDay()],
  }),
];
const privateIds = PRACTICES.filter(
  (practice) =>
    practice.scope === "private" &&
    practice.checkIn.selection !== "manual_only",
).map((practice) => practice.id);
const contactPractice = PRACTICES.find(
  (practice) =>
    practice.scope === "connection" &&
    practice.checkIn.selection !== "manual_only",
);
const contactCue = "Ask before making a shared plan.";

const initial = {
  calendarDay: localClock(new Date()).day,
  setupComplete: screen !== "welcome",
  discovery: [],
  activeIds:
    screen === "welcome"
      ? []
      : query.get("journal") === "1"
        ? ["decisions.01", "listen.01"]
        : ["busy", "pausedBusy"].includes(screen)
          ? [contactPractice.id]
          : privateIds.slice(0, 3),
  savedIds: [],
  contexts: ["busy", "pausedBusy"].includes(screen)
    ? { [contactPractice.id]: { cue: contactCue } }
    : {},
  pauses:
    query.get("pause") === "contact"
      ? { contact: { scope: "contact", startedAt: Date.now(), endsAt: null } }
      : query.get("pause") === "full"
        ? { full: { scope: "full", startedAt: Date.now(), endsAt: null } }
        : screen === "pausedBusy"
          ? {
              contact: {
                scope: "contact",
                startedAt: Date.now(),
                endsAt: null,
              },
            }
          : screen === "paused"
            ? { full: { scope: "full", startedAt: Date.now(), endsAt: null } }
            : {},
  dayChoice: null,
};

const screens = {
  welcome: WelcomeScreen,
  today: TodayScreen,
  paused: TodayScreen,
  pausedBusy: TodayScreen,
  busy: TodayScreen,
  practices: PracticesScreen,
  catalog: CatalogScreen,
  replace: PracticeDetailScreen,
  detail: PracticeDetailScreen,
  discover: DiscoveryScreen,
  pause: PauseScreen,
};

// Native tabs are unavailable in the browser. This visual adapter keeps the
// real screen components mounted while switching tabs, including their date.
function EvidenceTabBar({ selected, onSelect }) {
  const icons = {
    Today: <path d="M3 10 12 3l9 7v10h-6v-7H9v7H3z" />,
    Plans: (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="M12 6v6l4 3" />
      </>
    ),
    Notes: (
      <>
        <path d="M6 3h8l5 5v13H6z" />
        <path d="M14 3v6h5M9 13h7M9 17h7" />
      </>
    ),
  };
  return (
    <View
      style={{
        flexDirection: "row",
        borderTopWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.surface,
        paddingVertical: 6,
      }}
    >
      {Object.keys(icons).map((label) => (
        <Pressable
          key={label}
          accessibilityRole="button"
          accessibilityLabel={label}
          onPress={() => onSelect(label)}
          style={{
            flex: 1,
            alignItems: "center",
            justifyContent: "center",
            minHeight: 54,
            gap: 2,
          }}
        >
          <View
            style={{
              borderRadius: 20,
              backgroundColor: selected === label ? colors.mint : "transparent",
              paddingHorizontal: 12,
              paddingVertical: 3,
            }}
          >
            <svg
              width="23"
              height="23"
              viewBox="0 0 24 24"
              fill="none"
              stroke={selected === label ? colors.action : colors.muted}
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              {icons[label]}
            </svg>
          </View>
          <Text
            style={{
              fontFamily: fonts.strong,
              fontSize: 12,
              color: selected === label ? colors.action : colors.muted,
            }}
          >
            {label}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}

function EvidenceTabs({
  state,
  dispatch,
  navigate,
  back,
  readDay,
  readPlans,
  openPlan,
  journal,
  openJournal,
  capacityServices,
  foreground,
}) {
  const [tab, setTab] = useState(screen === "notes" ? "Notes" : "Today");
  const [request, setRequest] = useState(null);
  function openPlans(day, section) {
    setRequest({ day, section, key: String(Number(request?.key || 0) + 1) });
    setTab("Plans");
  }
  return (
    <TabFrame>
      <View style={{ flex: 1 }}>
        <View style={{ flex: 1, display: tab === "Today" ? "flex" : "none" }}>
          <TodayScreen
            state={state}
            capacityServices={capacityServices}
            capacityMakeId={journal.makeId}
            enabled={foreground}
            dispatch={dispatch}
            navigate={navigate}
            back={back}
            now={now}
            readPlans={readPlans}
            openPlan={openPlan}
            openPlans={openPlans}
            openJournal={openJournal}
          />
        </View>
        <View style={{ flex: 1, display: tab === "Plans" ? "flex" : "none" }}>
          <PlansScreen
            today={today}
            initialDay={request?.day}
            focusSection={request?.section}
            requestKey={request?.key}
            readDay={readDay}
            openPlan={openPlan}
            createPlan={(day) => navigate("planEditor", { day })}
          />
        </View>
        {tab === "Notes" ? (
          <JournalNotes
            today={today}
            days={journal
              .list()
              .map((day) => ({ day, archived: journal.read(day).archived }))}
            openJournal={openJournal}
          />
        ) : null}
        <EvidenceTabBar selected={tab} onSelect={setTab} />
      </View>
    </TabFrame>
  );
}

function Harness() {
  const [state, setState] = useState(initial);
  const [plans, setPlans] = useState(examplePlans);
  const [journal] = useState(() => {
    const fixture = createJournalFixture({
      day: today,
      now,
      failFirst: query.get("fail") === "1",
      failCapacity: query.get("failCapacity") === "1",
      seeded: query.get("seeded") === "1",
      capacitySeed: query.get("capacity") === "seeded",
    });
    return fixture;
  });
  const [capacityServices] = useState(() => createCapacityServices(journal));
  const openJournal = (day) => navigate("journal", { day });
  const [stack, setStack] = useState([
    {
      screen,
      params:
        screen === "replace"
          ? { id: privateIds[3], slot: 0 }
          : screen === "journal"
            ? { day: today }
            : undefined,
    },
  ]);
  const navigate = (next, params) =>
    setStack((previous) => [...previous, { screen: next, params }]);
  const back = () =>
    setStack((previous) =>
      previous.length > 1 ? previous.slice(0, -1) : previous,
    );
  const routeNames = {
    "/add": "add",
    "/help": "help",
    "/capture/plan": "planEditor",
    "/capture/note": "noteCapture",
    "/today": "today",
  };
  const router = {
    push: (path) => navigate(routeNames[path]),
    replace: (path) =>
      setStack((previous) => [
        ...previous.slice(0, -1),
        { screen: routeNames[path] },
      ]),
    canGoBack: () => stack.length > 1,
    back,
  };
  const readDay = useCallback(
    async (day) => ({
      items: plans.filter((plan) => plan.day === day),
      later: plans.filter((plan) => plan.day === null),
      earlierOpen: plans.filter(
        (plan) =>
          plan.day && plan.day < day && plan.promise && plan.outcome === null,
      ),
      routines: plans.filter((plan) => plan.weekdays.length > 0),
    }),
    [plans],
  );
  const readPlans = useCallback(
    async (day) => ({
      items: plans.filter((plan) => plan.day === day),
      earlierOpen: plans.filter(
        (plan) =>
          plan.day && plan.day < day && plan.promise && plan.outcome === null,
      ),
    }),
    [plans],
  );
  const openPlan = (ref) => navigate("planDetail", { ref });
  const readOccurrence = useCallback(
    async (ref) => plans.find((plan) => plan.ref === ref) || null,
    [plans],
  );
  const savePlan = async (draft) => {
    const ref = "created-" + plans.length;
    setPlans((previous) => [
      ...previous,
      examplePlan(ref, draft.title, draft.day, draft.time, draft),
    ]);
    back();
  };
  const recordPlan = async (ref, outcome) => {
    setPlans((previous) =>
      previous.map((plan) =>
        plan.ref === ref
          ? { ...plan, outcome, revision: plan.revision + 1 }
          : plan,
      ),
    );
  };
  const editPlan = async (ref, draft) => {
    setPlans((previous) =>
      previous.map((plan) =>
        plan.ref === ref
          ? { ...plan, ...draft, revision: plan.revision + 1 }
          : plan,
      ),
    );
  };
  const dispatch = async (command) => {
    setState((previous) => {
      switch (command.type) {
        case "completeSetup":
          return { ...previous, setupComplete: true };
        case "setPractices":
          return { ...previous, setupComplete: true, activeIds: command.ids };
        case "setDiscovery":
          return { ...previous, discovery: command.keys };
        case "setPause":
          return {
            ...previous,
            pauses: {
              ...previous.pauses,
              [command.scope]: {
                scope: command.scope,
                startedAt: now.getTime(),
                endsAt: command.endsAt,
              },
            },
          };
        case "endPause": {
          const pauses = { ...previous.pauses };
          delete pauses[command.scope];
          return { ...previous, pauses };
        }
        default:
          throw new Error(
            "Unsupported browser fixture command: " + command.type,
          );
      }
    });
    return true;
  };
  return (
    <RouterProvider value={router}>
      <View style={{ flex: 1, height: "100%" }}>
        {stack.map((entry, index) => {
          const Screen = screens[entry.screen] || WelcomeScreen;
          const body =
            query.get("evidence") === "1" && index === 0 ? (
              <EvidenceTabs
                state={state}
                dispatch={dispatch}
                navigate={navigate}
                back={back}
                readDay={readDay}
                readPlans={readPlans}
                openPlan={openPlan}
                journal={journal}
                openJournal={openJournal}
                capacityServices={capacityServices}
                foreground={index === stack.length - 1}
              />
            ) : entry.screen === "add" ? (
              <AddRoute />
            ) : entry.screen === "plans" ? (
              <PlansScreen
                today={today}
                readDay={readDay}
                openPlan={openPlan}
                createPlan={(day) => navigate("planEditor", { day })}
              />
            ) : entry.screen === "planEditor" ? (
              <PlanEditor
                today={today}
                initial={
                  entry.params?.day
                    ? {
                        title: "",
                        day: entry.params.day,
                        time: null,
                        weekdays: [],
                        promise: false,
                        reminderTime: null,
                      }
                    : undefined
                }
                readDay={readDay}
                save={savePlan}
                cancel={back}
              />
            ) : entry.screen === "planDetail" ? (
              <PlanDetail
                today={today}
                refId={entry.params.ref}
                readOccurrence={readOccurrence}
                edit={editPlan}
                record={recordPlan}
                close={back}
              />
            ) : entry.screen === "journal" ? (
              <JournalScreen
                key={entry.params.day}
                day={entry.params.day}
                today={today}
                zone="UTC"
                entry={journal.read(entry.params.day)}
                neighbors={journal.neighbors(entry.params.day)}
                activeIds={state.activeIds}
                safety={safetyForState(state, now)}
                applyCommand={journal.apply}
                capacityServices={capacityServices}
                makeId={journal.makeId}
                reserveOffer={journal.reserve}
                now={() => now.getTime()}
                onDate={(day) =>
                  setStack((previous) => [
                    ...previous.slice(0, -1),
                    { screen: "journal", params: { day } },
                  ])
                }
                onClose={back}
                openPlan={() =>
                  navigate("planEditor", { day: entry.params.day })
                }
                findPractice={() => navigate("catalog")}
              />
            ) : (
              <Screen
                state={state}
                dispatch={dispatch}
                navigate={navigate}
                back={back}
                params={entry.params}
                setupDiscovery={[]}
                setSetupDiscovery={() => {}}
                now={now}
                capacityServices={capacityServices}
                capacityMakeId={journal.makeId}
                readPlans={
                  ["busy", "pausedBusy"].includes(entry.screen)
                    ? readPlans
                    : undefined
                }
                openPlan={openPlan}
                openPlans={(day, section) =>
                  navigate("plans", { day, section })
                }
              />
            );
          // Keep prior screens mounted so Back preserves their local state.
          return (
            <div
              key={index}
              style={{
                position: "absolute",
                inset: 0,
                display: index === stack.length - 1 ? "flex" : "none",
                flexDirection: "column",
              }}
            >
              {query.get("evidence") !== "1" &&
              ["today", "paused", "plans"].includes(entry.screen) ? (
                <TabFrame>{body}</TabFrame>
              ) : (
                body
              )}
            </div>
          );
        })}
      </View>
    </RouterProvider>
  );
}

createRoot(document.getElementById("root")).render(<Harness />);
