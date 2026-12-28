import React from "react";
import { Stack, useRouter } from "expo-router";
import { StyleSheet, View } from "react-native";
import { Heading, Screen, TextAction } from "../../components/ui";
import { CaptureChoice } from "../../screens/notes/CaptureChoices";

export default function AddRoute() {
  const router = useRouter();
  return (
    <Screen>
      <Stack.Screen options={{ title: "Add", headerShown: false }} />
      <View style={styles.header}>
        <Heading>Add</Heading>
        <TextAction
          label="Close"
          onPress={() =>
            router.canGoBack() ? router.back() : router.replace("/today")
          }
        />
      </View>
      <CaptureChoice
        kind="plan"
        onPress={() => router.replace("/capture/plan")}
      />
      <CaptureChoice
        kind="note"
        onPress={() => router.replace("/capture/note")}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    flexWrap: "wrap",
  },
});
