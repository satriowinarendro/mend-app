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

const screens = {
  practices: PracticesScreen,
  discover: DiscoveryScreen,
  catalog: CatalogScreen,
  detail: PracticeDetailScreen,
  pause: PauseScreen,
  day: DayScreen,
};
const titles: Record<keyof typeof screens, string> = {
  practices: "My practices",
  discover: "Find a practice",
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
    (!setup || ["discover", "catalog", "detail"].includes(screen));
  if (screen === "restore") {
    return (
      <Screen>
        <Stack.Screen options={{ title: "Restore backup" }} />
        <Heading>Restore backup</Heading>
        <Body>
          Backup restore is not available in this version. Your local data has
          not been changed.
        </Body>
        <ActionButton label="Back" onPress={navigation.back} />
      </Screen>
    );
  }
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
  const Component = screens[key];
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
      <Stack.Screen options={{ title: titles[key] }} />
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
