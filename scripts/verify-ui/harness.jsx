// This host renders the actual M1 screen components with disposable state.
// It has no database, credentials, device APIs, or network integrations.
import React, { useState } from "react";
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
import { PRACTICES } from "../../src/features/practices/catalog";
import { localClock } from "../../src/features/today/rules";

const query = new URLSearchParams(location.search);
const screen = query.get("screen") || "welcome";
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
    <View style={{ flex: 1, height: "100%" }}>
      {stack.map((entry, index) => {
        const Screen = screens[entry.screen] || WelcomeScreen;
        const body = (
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
            {["today", "paused"].includes(entry.screen) ? (
              <TabFrame>{body}</TabFrame>
            ) : (
              body
            )}
          </div>
        );
      })}
    </View>
  );
}

createRoot(document.getElementById("root")).render(<Harness />);
