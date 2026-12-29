import React from "react";
import { Stack, useLocalSearchParams } from "expo-router";
import {
  CatalogScreen,
  DayScreen,
  DiscoveryScreen,
  PauseScreen,
  PracticeDetailScreen,
  PracticesScreen,
} from "../screens/M1Screens";
import { ActionButton, Body, Heading, Screen } from "../components/ui";
import { useM1 } from "./M1Provider";
import { useM1Navigation } from "./useM1Navigation";
import { useSetupDraft } from "./SetupDraft";
import {
  SetupPreferencesScreen,
  SetupSituationsScreen,
  SetupSuggestionsScreen,
} from "../screens/SetupDiscoveryScreen";

const screens = {
  practices: PracticesScreen,
  discover: DiscoveryScreen,
  situations: SetupSituationsScreen,
  suggestions: SetupSuggestionsScreen,
  catalog: CatalogScreen,
  detail: PracticeDetailScreen,
  pause: PauseScreen,
  day: DayScreen,
};
const titles: Record<keyof typeof screens, string> = {
  practices: "My practices",
  discover: "Find a practice",
  situations: "A situation to consider",
  suggestions: "Practices to try",
  catalog: "Browse practices",
  detail: "Practice details",
  pause: "Pause reminders",
  day: "Change today’s day",
};

export function M1RouteScreen({ setup = false }: { setup?: boolean }) {
  const { screen, id, slot } = useLocalSearchParams<{
    screen: string;
    id?: string;
    slot?: string;
  }>();
  const { state, dispatch } = useM1();
  const navigation = useM1Navigation(state.setupComplete);
  const setupDraft = useSetupDraft();
  const allowed =
    Object.prototype.hasOwnProperty.call(screens, screen) &&
    (setup
      ? ["discover", "situations", "suggestions", "catalog", "detail"].includes(
          screen,
        )
      : !["situations", "suggestions"].includes(screen));
  if (!allowed) {
    return (
      <Screen>
        <Heading>Page unavailable</Heading>
        <Body>This page is unavailable.</Body>
        <ActionButton label="Back" onPress={navigation.back} />
      </Screen>
    );
  }
  const key = screen as keyof typeof screens;
  const Component =
    setup && key === "discover" ? SetupPreferencesScreen : screens[key];
  const parsedSlot = slot === undefined ? undefined : Number(slot);
  const params = {
    id: typeof id === "string" ? id : undefined,
    slot:
      parsedSlot !== undefined &&
      Number.isInteger(parsedSlot) &&
      parsedSlot >= 0 &&
      parsedSlot <= 2
        ? parsedSlot
        : undefined,
  };
  return (
    <>
      <Stack.Screen
        options={{
          title: titles[key],
          headerShown: !(
            setup && ["discover", "situations", "suggestions"].includes(key)
          ),
        }}
      />
      <Component
        state={state}
        dispatch={dispatch}
        {...navigation}
        {...(setup && setupDraft ? setupDraft : {})}
        params={params}
      />
    </>
  );
}
