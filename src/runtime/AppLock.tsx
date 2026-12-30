import React, {
  type ReactNode,
  useCallback,
  useEffect,
  useState,
  useSyncExternalStore,
} from "react";
import { AppState, View } from "react-native";
import * as LocalAuthentication from "expo-local-authentication";
import { ActionButton, Body, Heading, Screen } from "../components/ui";
import { storageNative } from "../storage/backupFile";
import { resumeInterruptedDeletion } from "../storage/database";
import {
  assertUnlocked,
  getSession,
  setForeground,
  setLockPreference,
  setUnlocked,
  subscribeSession,
} from "./sessionState";

export async function authenticate(): Promise<boolean> {
  const result = await LocalAuthentication.authenticateAsync({
    promptMessage: "Unlock Mend",
    cancelLabel: "Cancel",
    disableDeviceFallback: false,
  });
  return result.success;
}
export async function changeAppLock(enabled: boolean): Promise<boolean> {
  const epoch = getSession().epoch;
  assertUnlocked(epoch);
  if (!(await authenticate())) return false;
  assertUnlocked(epoch);
  if (enabled) {
    setLockPreference(true);
    try {
      await storageNative().setAppLockMarker();
    } catch (error) {
      setUnlocked(false);
      throw error;
    }
  } else await storageNative().clearAppLockMarker();
  setLockPreference(enabled);
  // A background transition during persistence must leave the session locked.
  if (enabled) {
    try {
      assertUnlocked(epoch);
    } catch {
      setUnlocked(false);
      return false;
    }
  } else {
    if (getSession().foreground && !getSession().unlocked) setUnlocked(true);
    try {
      assertUnlocked(epoch);
    } catch {
      return false;
    }
  }
  return true;
}

export function AppLockGate({ children }: { children: ReactNode }) {
  const session = useSyncExternalStore(
    subscribeSession,
    getSession,
    getSession,
  );
  const enabled = session.lock;
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    try {
      await resumeInterruptedDeletion();
      const lock = await storageNative().hasAppLockMarker();
      setError("");
      setLockPreference(lock);
      if (!lock) setUnlocked(true);
    } catch {
      setError("Mend could not verify local privacy settings. Try again.");
    }
  }, []);
  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (active) void load();
    });
    return () => {
      active = false;
    };
  }, [load]);
  useEffect(() => {
    const update = (state: string | null | undefined) => {
      const lock = getSession().lock;
      if (state === "active") {
        setForeground(true, lock !== false);
        if (lock === false && !getSession().unlocked) setUnlocked(true);
      }
      if (state === "background") setForeground(false, lock !== false);
    };
    update(AppState.currentState);
    const sub = AppState.addEventListener("change", update);
    return () => sub.remove();
  }, []);
  async function unlock() {
    if (busy || !getSession().foreground) return;
    setBusy(true);
    setError("");
    try {
      const epoch = getSession().epoch;
      const ok = await authenticate();
      if (ok && getSession().foreground && getSession().epoch === epoch)
        setUnlocked(true);
      else setError("Unlock was cancelled. Try again.");
    } catch {
      setError("Device authentication is unavailable. Try again.");
    } finally {
      setBusy(false);
    }
  }
  if (enabled === null)
    return (
      <Screen safeTop>
        <Heading>Mend</Heading>
        <Body>{error || "Checking privacy settings…"}</Body>
        {error ? (
          <ActionButton label="Try again" onPress={() => void load()} />
        ) : null}
      </Screen>
    );
  const showPrivate =
    session.unlocked && (session.foreground || session.lock === false);
  return (
    <>
      {showPrivate ? <View style={{ flex: 1 }}>{children}</View> : null}
      {!showPrivate ? (
        <Screen safeTop>
          <Heading>Mend is locked</Heading>
          <Body>Use your device authentication to open Mend.</Body>
          {error ? <Body accessibilityLiveRegion="polite">{error}</Body> : null}
          <ActionButton
            label="Unlock Mend"
            disabled={busy || !session.foreground}
            onPress={() => void unlock()}
          />
        </Screen>
      ) : null}
    </>
  );
}
