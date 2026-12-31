import React, { useRef, useState, useSyncExternalStore } from "react";
import { AppState, Pressable, StyleSheet, Text, View } from "react-native";
import { DiscoveryKey, M1Command, M1State } from "../features/practices/types";
import type { SituationKey } from "../features/practices/catalog";
import { safetyForState } from "../features/today/rules";
import { colors, fonts, spacing } from "../theme";
import { ActionButton } from "../components/ui";
import type { SetupHandoff } from "../runtime/SetupHandoff";
import { KeyboardScrollView, SafeAreaFrame } from "../components/layout";

export type M1Route =
  | "today"
  | "practices"
  | "discover"
  | "situations"
  | "suggestions"
  | "catalog"
  | "detail"
  | "pause"
  | "day"
  | "review"
  | "history"
  | "restore"
  | "finishSetup";

export interface M1Params {
  id?: string;
  slot?: number;
  returnTo?: "finish-setup";
}

export interface M1ScreenProps {
  state: M1State;
  dispatch: (command: M1Command) => Promise<boolean>;
  navigate: (route: M1Route, params?: M1Params) => void;
  back: () => void;
  params?: M1Params;
  hasRouteHeader?: boolean;
  setupHandoff?: SetupHandoff;
  setupDiscovery?: DiscoveryKey[];
  setSetupDiscovery?: (keys: DiscoveryKey[]) => void;
  setupSituations?: SituationKey[];
  setSetupSituations?: (keys: SituationKey[]) => void;
}

export const groupLabels: Record<DiscoveryKey, string> = {
  trust: "Rebuild trust",
  connection: "Feel more connected",
  communication: "Communicate better",
  consistency: "Become more consistent",
  teamwork: "Be a better teammate",
  strengthen: "Strengthen our relationship",
};

// One clock subscription serves mounted screens and refreshes on foreground.
let clockSnapshot = Date.now();
const clockListeners = new Set<() => void>();
let clockTimer: ReturnType<typeof setTimeout> | undefined;
let clockAppState: ReturnType<typeof AppState.addEventListener> | undefined;
function refreshClock() {
  clockSnapshot = Date.now();
  for (const listener of clockListeners) listener();
}
function scheduleClock() {
  if (clockTimer) clearTimeout(clockTimer);
  clockTimer = setTimeout(
    () => {
      refreshClock();
      scheduleClock();
    },
    60000 - (Date.now() % 60000),
  );
}
function subscribeClock(listener: () => void) {
  clockListeners.add(listener);
  if (clockListeners.size === 1) {
    refreshClock();
    scheduleClock();
    clockAppState = AppState.addEventListener("change", (state) => {
      if (state === "active") {
        refreshClock();
        scheduleClock();
      } else if (clockTimer) {
        clearTimeout(clockTimer);
      }
    });
  }
  return () => {
    clockListeners.delete(listener);
    if (clockListeners.size === 0) {
      if (clockTimer) clearTimeout(clockTimer);
      clockAppState?.remove();
    }
  };
}
function getClockSnapshot() {
  return clockSnapshot;
}
export function useNow(): Date {
  const timestamp = useSyncExternalStore(
    subscribeClock,
    getClockSnapshot,
    getClockSnapshot,
  );
  return new Date(timestamp);
}

export function useWrite(dispatch: M1ScreenProps["dispatch"]) {
  const inFlight = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function write(command: M1Command): Promise<boolean> {
    if (inFlight.current) return false;
    inFlight.current = true;
    setBusy(true);
    setError("");
    try {
      const ok = await dispatch(command);
      if (!ok) setError("The change could not be saved. Please try again.");
      return ok;
    } catch {
      setError("The change could not be saved. Please try again.");
      return false;
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }
  return { busy, error, write };
}

export function Page({
  title,
  children,
}: React.PropsWithChildren<{ title?: string }>) {
  return (
    <SafeAreaFrame edges={["left", "right", "bottom"]} style={styles.page}>
      <KeyboardScrollView
        style={styles.page}
        contentContainerStyle={styles.content}
        contentInsetAdjustmentBehavior="never"
      >
        {title ? (
          <Text accessibilityRole="header" style={styles.title}>
            {title}
          </Text>
        ) : null}
        {children}
      </KeyboardScrollView>
    </SafeAreaFrame>
  );
}

export function Copy({ children }: React.PropsWithChildren) {
  return <Text style={styles.copy}>{children}</Text>;
}

export function Section({
  title,
  children,
}: React.PropsWithChildren<{ title: string }>) {
  return (
    <View style={styles.section}>
      <Text accessibilityRole="header" style={styles.sectionTitle}>
        {title}
      </Text>
      {children}
    </View>
  );
}

export function Action({
  label,
  onPress,
  primary = false,
  selected,
  disabled = false,
}: {
  label: string;
  onPress: () => void;
  primary?: boolean;
  selected?: boolean;
  disabled?: boolean;
}) {
  if (primary && selected === undefined)
    return <ActionButton label={label} onPress={onPress} disabled={disabled} />;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{
        disabled,
        ...(selected === undefined ? {} : { selected }),
      }}
      disabled={disabled}
      onPress={onPress}
      android_ripple={{ color: "#A8CFC3" }}
      style={({ pressed }) => [
        styles.action,
        primary && styles.primary,
        selected && styles.selected,
        pressed && styles.pressed,
        disabled && styles.disabled,
      ]}
    >
      <Text style={[styles.actionText, primary && styles.primaryText]}>
        {selected ? "✓ " : ""}
        {label}
      </Text>
    </Pressable>
  );
}

export function ErrorText({ error }: { error: string }) {
  return error ? (
    <Text accessibilityLiveRegion="polite" style={styles.error}>
      {error}
    </Text>
  ) : null;
}

export function safetyFor(state: M1State, now: Date) {
  return safetyForState(state, now);
}

export const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.canvas },
  content: { padding: spacing.lg, gap: spacing.base, paddingBottom: 40 },
  title: { fontSize: 30, fontFamily: fonts.heading, color: colors.text },
  sectionTitle: { fontSize: 20, fontFamily: fonts.strong, color: colors.text },
  copy: {
    fontSize: 16,
    lineHeight: 24,
    fontFamily: fonts.body,
    color: colors.text,
  },
  section: { gap: 12 },
  cue: {
    color: colors.text,
    fontFamily: fonts.heading,
    fontSize: 26,
    lineHeight: 36,
  },
  landscape: { width: "100%", height: 130, borderRadius: 12 },
  card: {
    gap: 12,
    padding: 16,
    borderRadius: 16,
    backgroundColor: colors.mint,
  },
  practiceTitle: {
    color: colors.text,
    fontFamily: fonts.strong,
    fontSize: 20,
    lineHeight: 28,
  },
  practiceRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
    paddingVertical: spacing.xs,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  practiceRowStacked: {
    flexDirection: "column",
    alignItems: "stretch",
    gap: 0,
  },
  practiceRowView: {
    flex: 1,
    minHeight: 48,
    justifyContent: "center",
    paddingHorizontal: spacing.xs,
    paddingVertical: spacing.sm,
  },
  practiceRowViewStacked: {
    flex: 0,
    width: "100%",
  },
  practiceRowText: {
    color: colors.text,
    fontFamily: fonts.strong,
    fontSize: 16,
    lineHeight: 24,
  },
  manageAction: {
    minHeight: 48,
    minWidth: 48,
    justifyContent: "center",
    paddingHorizontal: spacing.xs,
    paddingVertical: spacing.sm,
    backgroundColor: "transparent",
  },
  manageActionStacked: {
    alignSelf: "flex-start",
  },
  manageActionMain: {
    alignSelf: "flex-start",
  },
  manageActionText: {
    color: colors.action,
    fontSize: 16,
    fontFamily: fonts.strong,
  },
  discoveryActions: { gap: spacing.sm },
  action: {
    minHeight: 48,
    justifyContent: "center",
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
  },
  primary: { backgroundColor: colors.action, borderColor: colors.action },
  selected: { backgroundColor: colors.mint, borderColor: colors.action },
  pressed: { opacity: 0.78 },
  disabled: { opacity: 0.55 },
  actionText: { color: colors.text, fontSize: 16, fontFamily: fonts.strong },
  primaryText: { color: colors.onAction },
  label: { color: colors.text, fontSize: 16, fontFamily: fonts.strong },
  input: {
    minHeight: 48,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    paddingHorizontal: 12,
    color: colors.text,
    fontSize: 16,
  },
  error: { color: "#8A3426", fontSize: 16 },
});
