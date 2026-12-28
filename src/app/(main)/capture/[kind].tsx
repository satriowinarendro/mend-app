import React from "react";
import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { ActionButton, Body, Heading, Screen } from "../../../components/ui";

export default function CaptureRoute() {
  const { kind } = useLocalSearchParams<{ kind: string }>();
  const router = useRouter();
  const isPlan = kind === "plan";
  const title = isPlan
    ? "Plan something"
    : kind === "note"
      ? "Save a note"
      : "Page unavailable";
  function back() {
    if (router.canGoBack()) router.back();
    else router.replace("/today");
  }
  return (
    <Screen>
      <Stack.Screen options={{ title }} />
      <Heading>{title}</Heading>
      <Body>
        {kind === "plan" || kind === "note"
          ? isPlan
            ? "Creating plans will be available in a later update."
            : "Saving notes will be available in a later update."
          : "This page is unavailable."}
      </Body>
      <ActionButton label="Back" onPress={back} />
    </Screen>
  );
}
