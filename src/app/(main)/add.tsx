import React from "react";
import { useRouter } from "expo-router";
import { ActionButton, Heading, Screen, TextAction } from "../../components/ui";

export default function AddRoute() {
  const router = useRouter();
  return (
    <Screen>
      <Heading>Add</Heading>
      <ActionButton
        label="Plan something"
        onPress={() => router.replace("/capture/plan")}
      />
      <ActionButton
        label="Save a note"
        onPress={() => router.replace("/capture/note")}
      />
      <TextAction
        label="Cancel"
        onPress={() =>
          router.canGoBack() ? router.back() : router.replace("/today")
        }
      />
    </Screen>
  );
}
