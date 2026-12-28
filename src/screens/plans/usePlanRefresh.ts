import { useCallback, useState } from "react";
import { AppState } from "react-native";
import { useFocusEffect, useIsFocused } from "expo-router";

// Refresh on return from an editor or background, without querying on clock ticks.
export function usePlanRefresh() {
  const [key, setKey] = useState(0);
  const focused = useIsFocused();
  const [foreground, setForeground] = useState(
    () =>
      AppState.currentState !== "background" &&
      AppState.currentState !== "inactive",
  );
  useFocusEffect(
    useCallback(() => {
      setKey((value) => value + 1);
      setForeground(
        AppState.currentState !== "background" &&
          AppState.currentState !== "inactive",
      );
      const subscription = AppState.addEventListener("change", (state) => {
        setForeground(state === "active");
        if (state === "active") setKey((value) => value + 1);
      });
      return () => subscription.remove();
    }, []),
  );
  return { key, focused: focused && foreground };
}

let navigationRequest = 0;

// A new request also works when the Plans tab is already mounted.
export function nextPlansRequest(): string {
  navigationRequest += 1;
  return String(navigationRequest);
}
