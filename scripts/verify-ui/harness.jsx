// This host renders the actual screen components with disposable state.
// It has no database, credentials, device APIs, or network integrations.
import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { createRoot } from "react-dom/client";
import { View } from "react-native-web";
import {
  TodayScreen,
  PauseScreen,
  PracticesScreen,
  CatalogScreen,
  PracticeDetailScreen,
  DiscoveryScreen,
} from "../../src/screens/M1Screens";
import {
  SetupPreferencesScreen,
  SetupSituationsScreen,
  SetupSuggestionsScreen,
} from "../../src/screens/SetupDiscoveryScreen";
import { TabFrame, MendTabBarView } from "../../src/components/TabFrame";
import AddRoute from "../../src/app/(main)/add";
import { RouterProvider, RouteProvider } from "./router";
import { PlansScreen } from "../../src/screens/plans/PlansScreen";
import { PlanEditor } from "../../src/screens/plans/PlanEditor";
import { PlanDetail } from "../../src/screens/plans/PlanDetail";
import { PRACTICES } from "../../src/features/practices/catalog";
import { localClock, safetyForState } from "../../src/features/today/rules";
import { JournalScreen } from "../../src/screens/journal/JournalScreen";
import NotesRoute from "../../src/app/(main)/(tabs)/notes";
import ArchiveRoute from "../../src/app/(main)/notes/archive";
import NoteRoute from "../../src/app/(main)/note/[id]";
import { NoteCaptureView } from "../../src/screens/notes/NoteRouteViews";
import { PlanCaptureView } from "../../src/screens/plans/PlanRouteViews";
import {
  readTodayNotes,
  readPlanDay as readFixtureDay,
  readPlanOccurrence as readFixtureOccurrence,
  editPlan as editFixturePlan,
  recordPlanOutcome as recordFixtureOutcome,
} from "./note-fixture";
import { createJournalFixture } from "./journal-fixture";
import { createCapacityServices } from "./capacity-storage";
import { BrowserSettings, BrowserTransitions } from "./settings-harness";
import { BrowserReminderDestination } from "./reminder-destination-harness";
import { BrowserReview } from "./review-harness";
import { createReviewFixture } from "./review-fixture";
import { BrowserM1Provider } from "./m1-fixture";
import { BrowserPrivacy, BrowserRestore } from "./privacy-harness";
import { FinishSetupScreen } from "../../src/screens/settings/FinishSetupScreen";
import { createSetupHandoff } from "../../src/runtime/SetupHandoff";
import { BrowserLock } from "./lock-harness";

const query = new URLSearchParams(location.search);
const screen = query.get("screen") || "setupFind";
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
  calendarDay:
    query.get("stale") === "1"
      ? offsetDay(today, -1)
      : localClock(new Date()).day,
  setupComplete: !["setupFind", "situations", "suggestions"].includes(screen),
  discovery: [],
  activeIds: ["setupFind", "situations", "suggestions"].includes(screen)
    ? []
    : query.get("todayVariant")
      ? ["reliable.02"]
      : query.get("journal") === "1" || query.get("review") === "1"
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
  dayChoice:
    query.get("rest") === "1"
      ? { day: today, dayType: null, rest: true }
      : null,
};

const screens = {
  setupFind: SetupPreferencesScreen,
  situations: SetupSituationsScreen,
  suggestions: SetupSuggestionsScreen,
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
  day: PauseScreen,
};
const routeHeaderTitles = {
  practices: "My practices",
  discover: "Find a practice",
  catalog: "Browse practices",
};

// The browser adapter uses the same shared tab bar and feature routes as the app.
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
  const [tab, setTab] = useState(
    screen === "notes" ? "notes" : screen === "plans" ? "plans" : "today",
  );
  const [request, setRequest] = useState(null);
  function openPlans(day, section) {
    setRequest({ day, section, key: String(Number(request?.key || 0) + 1) });
    setTab("plans");
  }
  return (
    <View style={{ flex: 1 }}>
      <View style={{ flex: 1, display: tab === "notes" ? "none" : "flex" }}>
        <TabFrame>
          <View style={{ flex: 1, display: tab === "today" ? "flex" : "none" }}>
            <TodayScreen
              state={state}
              capacityServices={capacityServices}
              capacityMakeId={journal.makeId}
              enabled={foreground && tab === "today"}
              dispatch={dispatch}
              navigate={navigate}
              back={back}
              now={now}
              readPlans={readPlans}
              openPlan={openPlan}
              openPlans={openPlans}
              openJournal={openJournal}
              openQuickCheckIn={(day) =>
                navigate("journal", { day, quickCheckIn: "1" })
              }
              openCapacityReminders={() => navigate("transitions")}
              readNotes={readTodayNotes}
              openNote={(id) => navigate("noteDetail", { id })}
            />
          </View>
          <View style={{ flex: 1, display: tab === "plans" ? "flex" : "none" }}>
            <PlansScreen
              today={today}
              initialDay={request?.day}
              focusSection={request?.section}
              requestKey={request?.key}
              readDay={(day) => readDay(day)}
              openPlan={openPlan}
              createPlan={(day) => navigate("planEditor", { day })}
            />
          </View>
        </TabFrame>
      </View>
      <RouteProvider focused={tab === "notes"}>
        <View style={{ flex: 1, display: tab === "notes" ? "flex" : "none" }}>
          <NotesRoute />
        </View>
      </RouteProvider>
      <MendTabBarView
        items={["today", "plans", "notes"].map((name) => ({
          name,
          selected: name === tab,
          onPress: () => setTab(name),
        }))}
        onAdd={() => navigate("add")}
      />
    </View>
  );
}

function BrowserAlert() {
  const [alert, setAlert] = useState(null);
  useEffect(() => {
    const show = (event) => setAlert(event.detail);
    window.addEventListener("mend-alert", show);
    return () => window.removeEventListener("mend-alert", show);
  }, []);
  if (!alert) return null;
  return (
    <div
      role="alertdialog"
      aria-label={alert.title}
      style={{
        position: "absolute",
        inset: 0,
        zIndex: 100,
        background: "#173c3877",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <div
        style={{
          background: "white",
          padding: 24,
          borderRadius: 20,
          maxWidth: "85%",
        }}
      >
        <h2>{alert.title}</h2>
        <p>{alert.message}</p>
        {alert.buttons.map((button) => (
          <button
            key={button.text}
            onClick={() => {
              setAlert(null);
              button.onPress?.();
            }}
          >
            {button.text}
          </button>
        ))}
      </div>
    </div>
  );
}

function Harness() {
  const [state, setState] = useState(initial);
  const [setupDiscovery, setSetupDiscovery] = useState(
    screen === "suggestions" ? ["trust", "connection"] : [],
  );
  const [setupSituations, setSetupSituations] = useState(
    screen === "suggestions" ? ["invitation"] : [],
  );
  const [plans, setPlans] = useState(() =>
    query.get("todayVariant") === "practice"
      ? []
      : query.get("todayVariant") === "plan"
        ? [examplePlan("p1", "Pick up groceries", today, 1050)]
        : examplePlans,
  );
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
  const [review] = useState(() =>
    createReviewFixture(journal, today, query.get("review") === "1"),
  );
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
  const [setupHandoff] = useState(createSetupHandoff);
  const selectedMain = useRef(null);
  const stackRef = useRef(stack);
  useEffect(() => {
    stackRef.current = stack;
  }, [stack]);
  const [guards] = useState(() => new Map());
  const navigate = useCallback(
    (next, params) => {
      if (
        next === "today" &&
        setupHandoff.enterFromToday(selectedMain.current)
      ) {
        setStack([{ screen: "finishSetup" }]);
        return;
      }
      if (next === "finishSetup") {
        setStack((previous) => {
          const index = previous.findLastIndex(
            (entry) => entry.screen === "finishSetup",
          );
          return index >= 0 ? previous.slice(0, index + 1) : previous;
        });
        return;
      }
      setStack((previous) => [
        ...previous,
        next === "history"
          ? { screen: "reviewHistory", params: { practice: params?.id } }
          : { screen: next, params },
      ]);
    },
    [setStack, setupHandoff],
  );
  const pop = useCallback(() => {
    setStack((previous) =>
      previous.length > 1 ? previous.slice(0, -1) : previous,
    );
  }, [setStack]);
  const back = useCallback(() => {
    const guard = guards.get(stackRef.current.length - 1);
    if (guard) guard(pop);
    else pop();
  }, [guards, pop]);
  const openDailyCheckIn = useCallback(
    (day, grouped) => {
      const entry = day
        ? { screen: "journal", params: { day, quickCheckIn: "1" } }
        : { screen: "today" };
      setStack((previous) => [
        ...(grouped ? previous : previous.slice(0, -1)),
        entry,
      ]);
    },
    [setStack],
  );
  const routeEntry = useCallback((path) => {
    const pathname = typeof path === "string" ? path : path.pathname;
    const params = typeof path === "string" ? undefined : path.params;
    const names = {
      "/add": "add",
      "/help": "help",
      "/settings": "settings",
      "/settings/transitions": "transitions",
      "/settings/privacy": "privacy",
      "/restore": "restore",
      "/[screen]": params?.screen,
      "/capture/plan": "planEditor",
      "/capture/note": "noteCapture",
      "/today": "today",
      "/notes": "notes",
      "/notes/archive": "noteArchive",
      "/note/[id]": "noteDetail",
      "/journal/[day]": "journal",
      "/plan/[ref]": "planDetail",
    };
    const name =
      pathname === "/capture/[kind]"
        ? params?.kind === "plan"
          ? "planCapture"
          : "noteCapture"
        : names[pathname];
    if (!name) throw new Error("Unsupported browser route: " + pathname);
    return { screen: name, params };
  }, []);
  const router = useMemo(
    () => ({
      push: (path) => {
        const entry = routeEntry(path);
        navigate(entry.screen, entry.params);
      },
      replace: (path) => {
        const entry = routeEntry(path);
        setStack((previous) => [...previous.slice(0, -1), entry]);
      },
      canGoBack: () => stackRef.current.length > 1,
      back,
    }),
    [navigate, back, routeEntry, setStack],
  );
  const readDay = useCallback(
    async (day) => {
      const fixture = await readFixtureDay(day);
      const created = (items) =>
        items.filter((item) => item.creationOrder >= 10000);
      return {
        items: [
          ...plans.filter((plan) => plan.day === day),
          ...created(fixture.items),
        ],
        later: [
          ...plans.filter((plan) => plan.day === null),
          ...created(fixture.later),
        ],
        earlierOpen: plans.filter(
          (plan) =>
            plan.day && plan.day < day && plan.promise && plan.outcome === null,
        ),
        routines: [
          ...plans.filter((plan) => plan.weekdays.length > 0),
          ...created(fixture.routines),
        ],
      };
    },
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
    async (ref) =>
      plans.find((plan) => plan.ref === ref) ||
      (await readFixtureOccurrence(ref)),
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
    if (!plans.some((plan) => plan.ref === ref))
      return recordFixtureOutcome(ref, outcome);
    setPlans((previous) =>
      previous.map((plan) =>
        plan.ref === ref
          ? { ...plan, outcome, revision: plan.revision + 1 }
          : plan,
      ),
    );
  };
  const editPlan = async (ref, draft) => {
    if (!plans.some((plan) => plan.ref === ref))
      return editFixturePlan(ref, draft);
    setPlans((previous) =>
      previous.map((plan) =>
        plan.ref === ref
          ? {
              ...plan,
              ...draft,
              practiceId: draft.practiceId ?? null,
              reminderOffsetMinutes: draft.reminderOffsetMinutes,
              revision: plan.revision + 1,
            }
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
          selectedMain.current = command.ids[0];
          return {
            ...previous,
            setupComplete: true,
            activeIds: command.ids,
            discovery: command.discovery ?? previous.discovery,
          };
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
        case "setDayChoice":
          return {
            ...previous,
            dayChoice: {
              day: command.day,
              dayType: command.dayType,
              rest: command.rest,
            },
          };
        default:
          throw new Error(
            "Unsupported browser fixture command: " + command.type,
          );
      }
    });
    return true;
  };
  return (
    <BrowserM1Provider state={state}>
      <RouterProvider value={router}>
        <View style={{ flex: 1, height: "100%" }}>
          {stack.map((entry, index) => {
            const Screen = screens[entry.screen] || SetupPreferencesScreen;
            const headerTitle = routeHeaderTitles[entry.screen];
            const body =
              query.get("evidence") === "1" &&
              index === 0 &&
              entry.screen !== "lock" ? (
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
              ) : [
                  "review",
                  "reviewDays",
                  "reviewHistory",
                  "reviewImpression",
                ].includes(entry.screen) ? (
                <BrowserReview
                  screen={entry.screen}
                  params={entry.params}
                  fixture={review}
                  state={state}
                  today={today}
                  now={now}
                  navigate={navigate}
                  back={back}
                />
              ) : entry.screen === "lock" ? (
                <BrowserLock />
              ) : entry.screen === "reminderDestination" ? (
                <BrowserReminderDestination
                  capacity={capacityServices}
                  close={() => navigate("today")}
                  openDailyCheckIn={openDailyCheckIn}
                />
              ) : entry.screen === "finishSetup" ? (
                <FinishSetupScreen
                  activeIds={state.activeIds}
                  addPractice={() =>
                    navigate("catalog", {
                      slot: state.activeIds.length,
                      returnTo: "finish-setup",
                    })
                  }
                  openCapacityReminders={() => navigate("transitions")}
                  continueToToday={() => {
                    setupHandoff.finish();
                    setStack([{ screen: "today" }]);
                  }}
                />
              ) : entry.screen === "settings" ? (
                <BrowserSettings />
              ) : entry.screen === "transitions" ? (
                <BrowserTransitions />
              ) : entry.screen === "privacy" ? (
                <BrowserPrivacy mode={entry.params?.mode} />
              ) : entry.screen === "restore" ? (
                <BrowserRestore />
              ) : entry.screen === "add" ? (
                <AddRoute />
              ) : entry.screen === "noteCapture" ? (
                <NoteCaptureView />
              ) : entry.screen === "noteDetail" ? (
                <NoteRoute />
              ) : entry.screen === "noteArchive" ? (
                <ArchiveRoute />
              ) : entry.screen === "planCapture" ? (
                <PlanCaptureView
                  sourceNoteId={entry.params?.sourceNoteId}
                  requestedDay={entry.params?.day}
                />
              ) : entry.screen === "notes" ? (
                <NotesRoute />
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
                  safety={safetyForState(state, now)}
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
                  safety={safetyForState(state, now)}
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
                  initialQuickCheckIn={entry.params?.quickCheckIn === "1"}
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
                  setupHandoff={setupHandoff}
                  openQuickCheckIn={(day) =>
                    navigate("journal", { day, quickCheckIn: "1" })
                  }
                  openCapacityReminders={() => navigate("transitions")}
                  openJournal={openJournal}
                  params={entry.params}
                  hasRouteHeader={!!headerTitle}
                  setupDiscovery={setupDiscovery}
                  setSetupDiscovery={setSetupDiscovery}
                  setupSituations={setupSituations}
                  setSetupSituations={setSetupSituations}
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
                <RouteProvider
                  focused={index === stack.length - 1}
                  params={entry.params}
                  index={index}
                  guards={guards}
                >
                  {headerTitle ? (
                    <div
                      style={{
                        height: 56,
                        flexShrink: 0,
                        display: "flex",
                        flexDirection: "row",
                        alignItems: "center",
                        gap: 12,
                        paddingLeft: 16,
                        paddingRight: 16,
                        background: "#FCFBF7",
                        borderBottom: "1px solid #A5B7AF",
                      }}
                    >
                      {index > 0 ? (
                        <button
                          aria-label="Back"
                          onClick={back}
                          style={{
                            minWidth: 48,
                            minHeight: 48,
                            border: 0,
                            background: "transparent",
                            color: "#173C38",
                            fontSize: 28,
                          }}
                        >
                          ‹
                        </button>
                      ) : null}
                      <h1
                        style={{
                          margin: 0,
                          color: "#173C38",
                          fontFamily: "DMSans_600SemiBold",
                          fontSize: 18,
                          lineHeight: "24px",
                          fontWeight: 600,
                        }}
                      >
                        {headerTitle}
                      </h1>
                    </div>
                  ) : null}
                  {query.get("evidence") !== "1" &&
                  ["today", "paused", "plans"].includes(entry.screen) ? (
                    <TabFrame>{body}</TabFrame>
                  ) : (
                    body
                  )}
                </RouteProvider>
              </div>
            );
          })}
          <BrowserAlert />
        </View>
      </RouterProvider>
    </BrowserM1Provider>
  );
}

createRoot(document.getElementById("root")).render(<Harness />);
