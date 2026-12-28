import React, { useState } from "react";
import { Button, Text, View } from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { readFixture, saveFixture } from "../storage/database";
import { checkFixtureFile } from "../storage/fixtureFile";

export default function FoundationCheck() {
  const [status, setStatus] = useState("Synthetic foundation check");
  const [busy, setBusy] = useState(false);

  async function check(save: boolean) {
    setBusy(true);
    try {
      if (save) await saveFixture();
      const body = await readFixture();
      setStatus(body === null ? "No fixture saved" : body);
    } catch {
      setStatus("Protected storage unavailable. Recovery required.");
    } finally {
      setBusy(false);
    }
  }

  async function checkFile() {
    setBusy(true);
    try {
      setStatus(
        (await checkFixtureFile())
          ? "Synthetic JSON file round trip passed"
          : "Synthetic JSON file round trip failed",
      );
    } catch {
      setStatus("Synthetic JSON file check failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <SafeAreaProvider>
      <SafeAreaView style={{ flex: 1 }}>
        <View style={{ padding: 24, gap: 12 }}>
          <Text accessibilityRole="header">Mend foundation</Text>
          <Text accessibilityLiveRegion="polite">{status}</Text>
          <Button
            title="Save fictional entry"
            disabled={busy}
            onPress={() => void check(true)}
          />
          <Button
            title="Read fictional entry"
            disabled={busy}
            onPress={() => void check(false)}
          />
          <Button
            title="Check synthetic JSON file"
            disabled={busy}
            onPress={() => void checkFile()}
          />
        </View>
      </SafeAreaView>
    </SafeAreaProvider>
  );
}
