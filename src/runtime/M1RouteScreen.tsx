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
import { useSetupHandoff } from "./SetupHandoff";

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
  day: "Pause reminders",
};

export function M1RouteScreen({ setup = false }: { setup?: boolean }) {
  const { screen, id, slot, returnTo } = useLocalSearchParams<{
    screen: string;
    id?: string;
    slot?: string;
    returnTo?: string;
  }>();
  const { state, dispatch } = useM1();
  const navigation = useM1Navigation(state.setupComplete);
  const setupDraft = useSetupDraft();
  const setupHandoff = useSetupHandoff();
  const allowed =
    Object.prototype.hasOwnProperty.call(screens, screen) &&
    (!setup || ["catalog", "detail"].includes(screen));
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
  const hasRouteHeader =
    key === "practices" || key === "discover" || key === "catalog";
  const parsedSlot = slot === undefined ? undefined : Number(slot);
  const params = {
    id: typeof id === "string" ? id : undefined,
    returnTo:
      returnTo === "finish-setup" ? ("finish-setup" as const) : undefined,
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
        setupHandoff={setupHandoff}
        {...navigation}
        {...(setup && setupDraft ? setupDraft : {})}
        params={params}
        hasRouteHeader={hasRouteHeader}
      />
    </>
  );
}
