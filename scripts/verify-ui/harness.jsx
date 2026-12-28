// This host renders the actual screen components with disposable state.
// It has no database, credentials, device APIs, or network integrations.
import React, { useCallback, useState } from "react";
import { createRoot } from "react-dom/client";
import { View } from "react-native-web";
import {
  WelcomeScreen,
  TodayScreen,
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
import { localClock } from "../../src/features/today/rules";

const query = new URLSearchParams(location.search);
const screen = query.get("screen") || "welcome";
const today = localClock(new Date()).day;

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
    outcome: null,
    ...extra,
  };
}

const examplePlans = [
  examplePlan("p1", "Prepare the meeting notes", today, 1140, {
    promise: true,
  }),
  examplePlan("p2", "Pick up the parcel", today, 1140),
  examplePlan("p3", "Check the library hours", today, 1140),
  examplePlan("p4", "Water the plants", today, 1140),
  examplePlan("p5", "Read the handout", today, null),
  examplePlan("p6", "Send the draft", today, 900, { outcome: "kept" }),
  examplePlan("p7", "Choose a book", null, null),
  examplePlan("p8", "Finish the outline", offsetDay(today, -1), 960, {
    promise: true,
  }),
  examplePlan("p9", "Review the week", today, 600, {
    weekdays: [new Date(today + "T12:00:00").getDay()],
  }),
];
const privateIds = PRACTICES.filter(
  (practice) =>
    practice.scope === "private" &&
    practice.checkIn.selection !== "manual_only",
).map((practice) => practice.id);

const initial = {
  calendarDay: localClock(new Date()).day,
  setupComplete: screen !== "welcome",
  discovery: [],
  activeIds: screen === "welcome" ? [] : privateIds.slice(0, 3),
  savedIds: [],
  contexts: {},
  pauses:
    screen === "paused"
      ? { full: { scope: "full", startedAt: Date.now(), endsAt: null } }
      : {},
  dayChoice: null,
};

const screens = {
  welcome: WelcomeScreen,
  today: TodayScreen,
  paused: TodayScreen,
  practices: PracticesScreen,
  catalog: CatalogScreen,
  replace: PracticeDetailScreen,
  detail: PracticeDetailScreen,
  discover: DiscoveryScreen,
};

function Harness() {
  const [state, setState] = useState(initial);
  const [plans, setPlans] = useState(examplePlans);
  const [stack, setStack] = useState([
    {
      screen,
      params: screen === "replace" ? { id: privateIds[3], slot: 0 } : undefined,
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
            entry.screen === "add" ? (
              <AddRoute />
            ) : entry.screen === "plans" ? (
              <PlansScreen
                today={today}
                readDay={readDay}
                openPlan={(ref) => navigate("planDetail", { ref })}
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
            ) : (
              <Screen
                state={state}
                dispatch={dispatch}
                navigate={navigate}
                back={back}
                params={entry.params}
                setupDiscovery={[]}
                setSetupDiscovery={() => {}}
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
              {["today", "paused", "plans"].includes(entry.screen) ? (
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
