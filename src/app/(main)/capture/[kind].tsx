import React from "react";
import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { ActionButton, Body, Heading, Screen } from "../../../components/ui";
import { PlanCaptureView } from "../../../screens/plans/PlanRouteViews";
import { NoteCaptureView } from "../../../screens/notes/NoteRouteViews";

export default function CaptureRoute() {
  const { kind, day, sourceNoteId } = useLocalSearchParams<{
    kind?: string;
    day?: string;
    sourceNoteId?: string;
  }>();
  const router = useRouter();
  if (kind === "plan") {
    return (
      <PlanCaptureView
        requestedDay={typeof day === "string" ? day : undefined}
        sourceNoteId={
          typeof sourceNoteId === "string" ? sourceNoteId : undefined
        }
      />
    );
  }
  if (kind === "note") return <NoteCaptureView />;
  return (
    <Screen>
      <Stack.Screen options={{ title: "Page unavailable" }} />
      <Heading>Page unavailable</Heading>
      <Body>This page is unavailable.</Body>
      <ActionButton
        label="Back"
        onPress={() =>
          router.canGoBack() ? router.back() : router.replace("/today")
        }
      />
    </Screen>
  );
}
