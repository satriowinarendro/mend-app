import React, { useState, useSyncExternalStore } from "react";
import {
  ActionButton,
  Body,
  Heading,
  Screen,
  TextAction,
} from "../../components/ui";
import { changeAppLock } from "../../runtime/AppLock";
import { getSession, subscribeSession } from "../../runtime/sessionState";

export function AppLockSettingsScreen({ back }: { back: () => void }) {
  const session = useSyncExternalStore(
    subscribeSession,
    getSession,
    getSession,
  );
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  async function change() {
    if (busy || session.lock === null) return;
    setBusy(true);
    setMessage("");
    try {
      if (!(await changeAppLock(!session.lock)))
        setMessage("Authentication was cancelled.");
    } catch {
      setMessage("App lock could not be changed. Try again.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <Screen>
      <Heading>App lock</Heading>
      <Body>Require your device authentication when returning to Mend.</Body>
      <Body>App lock is {session.lock ? "on" : "off"} on this device.</Body>
      {message ? <Body accessibilityLiveRegion="polite">{message}</Body> : null}
      <ActionButton
        label={session.lock ? "Turn off app lock" : "Turn on app lock"}
        disabled={busy || session.lock === null}
        onPress={() => void change()}
      />
      <TextAction label="Back" disabled={busy} onPress={back} />
    </Screen>
  );
}
