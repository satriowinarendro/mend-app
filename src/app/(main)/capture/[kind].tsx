import React from "react";
import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { ActionButton, Body, Heading, Screen } from "../../../components/ui";
import { PlanCaptureView } from "../../../screens/plans/PlanRouteViews";

export default function CaptureRoute() {
  const { kind, day } = useLocalSearchParams<{ kind?: string; day?: string }>();
  const router = useRouter();
  if (kind === "plan")
    return (
      <PlanCaptureView
        requestedDay={typeof day === "string" ? day : undefined}
      />
    );
  const title = kind === "note" ? "Save a note" : "Page unavailable";
  return (
    <Screen>
      <Stack.Screen options={{ title }} />
      <Heading>{title}</Heading>
      <Body>
        {kind === "note"
          ? "Saving notes will be available in a later update."
          : "This page is unavailable."}
      </Body>
      <ActionButton
        label="Back"
        onPress={() =>
          router.canGoBack() ? router.back() : router.replace("/today")
        }
      />
    </Screen>
  );
}
