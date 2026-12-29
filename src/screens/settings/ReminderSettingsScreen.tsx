import React, { useCallback, useEffect, useState } from "react";
import { AppState, Pressable, StyleSheet, Text, View } from "react-native";
import { Body, Heading, Screen, TextAction } from "../../components/ui";
import type { NotificationCapability } from "../../runtime/reminders/nativeReminders";
import { colors, fonts, radius, spacing } from "../../theme";
import { formatDay } from "../plans/planPresentation";

export function SettingsRow({
  label,
  description,
  onPress,
  disabled,
}: {
  label: string;
  description: string;
  onPress: () => void;
  disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${label}, ${description}`}
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      <View style={styles.rowContent}>
        <Text style={styles.label}>{label}</Text>
        <Text style={styles.description}>{description}</Text>
      </View>
      <Text accessible={false} style={styles.arrow}>
        ›
      </Text>
    </Pressable>
  );
}

export function ReminderSettingsScreen({
  readNotifications,
  reviewNotifications,
  readTransitionCount,
  readCoverage,
  openTransitions,
  openPause,
  openPrivacy,
  back,
  refreshKey = 0,
}: {
  readNotifications: () => Promise<NotificationCapability>;
  reviewNotifications: (state: NotificationCapability) => Promise<boolean>;
  readTransitionCount: () => Promise<{ total: number; enabled: number }>;
  readCoverage?: () => Promise<{ throughDay: string } | null>;
  openTransitions: () => void;
  openPause: () => void;
  openPrivacy?: (mode: "lock" | "backup" | "restore" | "delete") => void;
  back: () => void;
  refreshKey?: number;
}) {
  const [permission, setPermission] = useState<NotificationCapability | null>(
    null,
  );
  const [count, setCount] = useState<{ total: number; enabled: number } | null>(
    null,
  );
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState("");
  const [coverage, setCoverage] = useState<{ throughDay: string } | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [busy, setBusy] = useState(false);
  const refresh = useCallback(() => setAttempt((n) => n + 1), []);
  useEffect(() => {
    let active = true;
    void Promise.all([
      readNotifications(),
      readTransitionCount(),
      readCoverage?.().catch(() => null) ?? Promise.resolve(null),
    ]).then(
      ([status, total, prepared]) => {
        if (active) {
          setPermission(status);
          setCount(total);
          setCoverage(prepared);
          setError("");
        }
      },
      () => {
        if (active) {
          setCoverage(null);
          setError("Reminder settings could not be loaded. Try again.");
        }
      },
    );
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") refresh();
    });
    return () => {
      active = false;
      subscription.remove();
    };
  }, [
    readNotifications,
    readTransitionCount,
    readCoverage,
    attempt,
    refresh,
    refreshKey,
  ]);
  async function review() {
    if (!permission || busy) return;
    setBusy(true);
    setFeedback("");
    try {
      if (!(await reviewNotifications(permission)))
        setFeedback("Notification access still needs attention.");
    } catch {
      setFeedback("Notification access could not be reviewed. Try again.");
    } finally {
      setBusy(false);
      refresh();
    }
  }
  const permissionLabel =
    permission === null
      ? "Checking access…"
      : permission === "available"
        ? "Allowed"
        : permission === "permission_required" ||
            permission === "channel_missing"
          ? "Permission needed"
          : permission === "unavailable"
            ? "Unavailable on this device"
            : "Blocked";
  return (
    <Screen>
      <Heading>Settings</Heading>
      <Heading>Reminders</Heading>
      <SettingsRow
        label="Notifications"
        description={permissionLabel}
        disabled={permission === null || permission === "unavailable"}
        onPress={() => {
          if (permission && permission !== "unavailable") void review();
        }}
      />
      <SettingsRow
        label="Transition reminders"
        description={
          count === null
            ? "Checking reminders…"
            : count.total === 0
              ? "Off · No reminders set"
              : `${count.enabled} enabled · Check capacity`
        }
        onPress={openTransitions}
      />
      <SettingsRow
        label="Pause reminders"
        description="Review contact and full pauses"
        onPress={openPause}
      />
      {coverage ? (
        <Body>
          Repeating reminders checked through {formatDay(coverage.throughDay)}.
          Open Mend to refresh.
        </Body>
      ) : null}
      {feedback ? (
        <Body accessibilityLiveRegion="polite">{feedback}</Body>
      ) : null}
      {error ? <Body accessibilityLiveRegion="polite">{error}</Body> : null}
      {error ? <TextAction label="Refresh settings" onPress={refresh} /> : null}
      {openPrivacy ? (
        <>
          <Heading>Privacy</Heading>
          <SettingsRow
            label="App lock"
            description="Use device authentication"
            onPress={() => openPrivacy("lock")}
          />
          <SettingsRow
            label="Backup"
            description="Save a private copy"
            onPress={() => openPrivacy("backup")}
          />
          <SettingsRow
            label="Import JSON backup"
            description="Preview a backup before replacing"
            onPress={() => openPrivacy("restore")}
          />
          <SettingsRow
            label="Delete all"
            description="Remove local Mend data"
            onPress={() => openPrivacy("delete")}
          />
        </>
      ) : null}
      <TextAction label="Back" onPress={back} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: 64,
    padding: spacing.base,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.control,
    backgroundColor: colors.surface,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
  },
  rowContent: { flex: 1, gap: spacing.xs },
  label: { color: colors.text, fontFamily: fonts.strong, fontSize: 16 },
  description: { color: colors.muted, fontFamily: fonts.body, fontSize: 16 },
  arrow: { color: colors.action, fontSize: 22 },
  pressed: { opacity: 0.72 },
});
