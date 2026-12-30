import React, { useEffect, useState } from "react";
import {
  AppState,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { TodaySymbol } from "../today/TodayActions";
import {
  KeyboardViewport,
  useSheetInsets,
  useSheetScroll,
} from "../../components/layout";
import { ActionButton, Body, Heading, TextAction } from "../../components/ui";
import {
  dailyCheckInPresentation,
  readDailyCheckIn,
  saveDailyCheckIn,
  settleDailyCheckInSave,
} from "../../runtime/reminders/dailyCheckIn";
import { performReminderAction } from "../../runtime/reminders/reminderUi";
import { listTransitionReminders } from "../../storage/transitionReminderRepository";
import { colors, fonts, radius, spacing } from "../../theme";
import { PlanPickerDialog } from "../plans/PlanPickerDialog";
import { formatTime, inputTime, parseTime } from "../plans/planPresentation";

type DailySetting = Awaited<ReturnType<typeof readDailyCheckIn>>;
type Presentation = Awaited<ReturnType<typeof dailyCheckInPresentation>>;

function DailyEditor({
  initial,
  close,
}: {
  initial: DailySetting;
  close: () => void;
}) {
  const insets = useSheetInsets(spacing.lg);
  const { attach, onScroll, onScrollBy, getViewport } = useSheetScroll();
  const [minute, setMinute] = useState(initial.minute);
  const [picker, setPicker] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [presentation, setPresentation] = useState<Presentation | null>(null);
  const [setting, setSetting] = useState(initial);

  useEffect(() => {
    let live = true;
    const refresh = () => {
      void dailyCheckInPresentation().then(
        (value) => {
          if (live) setPresentation(value);
        },
        () => {
          if (live)
            setError("Reminder access could not be checked. Try again.");
        },
      );
    };
    refresh();
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") refresh();
    });
    return () => {
      live = false;
      sub.remove();
    };
  }, []);

  async function save(enabled: boolean) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await saveDailyCheckIn({ enabled, minute });
      setSetting({ enabled, minute, reviewed: true });
      await settleDailyCheckInSave(
        enabled && (!setting.enabled || !setting.reviewed),
      );
      if (!enabled) close();
      else setPresentation(await dailyCheckInPresentation());
    } catch {
      setError("The reminder could not be updated. Try again.");
    } finally {
      setBusy(false);
    }
  }
  async function review() {
    if (!presentation?.action || busy) return;
    setBusy(true);
    setError("");
    try {
      if (!(await performReminderAction(presentation.action)))
        setError("Reminder access still needs attention.");
      setPresentation(await dailyCheckInPresentation());
    } catch {
      setError("Reminder access could not be checked. Try again.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal
      visible
      transparent
      statusBarTranslucent
      navigationBarTranslucent
      animationType="slide"
      onRequestClose={busy ? () => undefined : close}
    >
      <KeyboardViewport onScrollBy={onScrollBy} getViewport={getViewport}>
        <View style={[styles.backdrop, insets.backdrop]}>
          <View accessibilityViewIsModal style={[styles.sheet, insets.sheet]}>
            <ScrollView
              ref={attach}
              onScroll={onScroll}
              scrollEventThrottle={16}
              keyboardShouldPersistTaps="handled"
              contentInsetAdjustmentBehavior="never"
              contentContainerStyle={styles.content}
            >
              <Heading>Check-in reminder</Heading>
              <Body>Choose one daily reminder for your active practices.</Body>
              <Body>Time · {formatTime(minute)}</Body>
              <TextAction
                label="Choose time"
                disabled={busy}
                onPress={() => setPicker(true)}
              />
              {setting.enabled && setting.reviewed ? (
                <>
                  <Body>
                    {presentation?.state === "scheduled"
                      ? "Daily reminder scheduled."
                      : presentation?.state === "paused"
                        ? "Delivery is paused."
                        : presentation?.state === "needs_attention"
                          ? "The reminder is saved. Delivery needs attention."
                          : presentation?.state === "no_practices"
                            ? "Choose a practice before receiving this reminder."
                            : "Checking reminder delivery…"}
                  </Body>
                  <ActionButton
                    label="Save changes"
                    disabled={busy}
                    onPress={() => void save(true)}
                  />
                  <TextAction
                    label="Turn off reminder"
                    disabled={busy}
                    onPress={() => void save(false)}
                  />
                </>
              ) : (
                <ActionButton
                  label="Turn on daily reminder"
                  disabled={busy}
                  onPress={() => void save(true)}
                />
              )}
              {setting.enabled && presentation?.action ? (
                <TextAction
                  label="Review reminder access"
                  disabled={busy}
                  onPress={() => void review()}
                />
              ) : null}
              {error ? (
                <Body accessibilityLiveRegion="polite">{error}</Body>
              ) : null}
              <TextAction label="Close" disabled={busy} onPress={close} />
            </ScrollView>
            {picker ? (
              <PlanPickerDialog
                mode="time"
                value={inputTime(minute)}
                onDismiss={() => setPicker(false)}
                onConfirm={(value) => {
                  const parsed = parseTime(value);
                  if (parsed != null) setMinute(parsed);
                  setPicker(false);
                }}
              />
            ) : null}
          </View>
        </View>
      </KeyboardViewport>
    </Modal>
  );
}

export function DailyCheckInAction({
  refreshKey = 0,
  today = false,
}: {
  refreshKey?: number;
  today?: boolean;
}) {
  const [setting, setSetting] = useState<DailySetting | null>(null);
  const [editing, setEditing] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let live = true;
    void readDailyCheckIn().then(
      (value) => {
        if (live) {
          setSetting(value);
          setFailed(false);
        }
      },
      () => {
        if (live) setFailed(true);
      },
    );
    return () => {
      live = false;
    };
  }, [attempt, refreshKey]);
  if (failed)
    return (
      <TextAction
        label="Retry check-in reminder"
        onPress={() => setAttempt((n) => n + 1)}
      />
    );
  if (!setting) return null;
  const label =
    setting.enabled && setting.reviewed
      ? `${today ? "Daily reminder" : "Edit check-in reminder"} · ${formatTime(setting.minute)}`
      : "Set check-in reminder";
  return (
    <>
      {today ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={label}
          accessibilityHint={
            setting.enabled && setting.reviewed ? "Edit reminder" : undefined
          }
          onPress={() => setEditing(true)}
          style={({ pressed }) => [
            styles.todayAction,
            pressed && styles.actionPressed,
          ]}
        >
          <Text style={styles.todayActionText}>{label}</Text>
        </Pressable>
      ) : (
        <TextAction
          label={label}
          accessibilityHint={
            setting.enabled && setting.reviewed ? "Edit reminder" : undefined
          }
          onPress={() => setEditing(true)}
        />
      )}
      {editing ? (
        <DailyEditor
          initial={setting}
          close={() => {
            setEditing(false);
            setAttempt((n) => n + 1);
          }}
        />
      ) : null}
    </>
  );
}

export function CapacityReminderAction({
  open,
  refreshKey = 0,
  today = false,
}: {
  open: () => void;
  refreshKey?: number;
  today?: boolean;
}) {
  const [hasReminders, setHasReminders] = useState<boolean | null>(null);
  useEffect(() => {
    let live = true;
    const refresh = () => {
      void listTransitionReminders().then(
        (items) => {
          if (live) setHasReminders(items.length > 0);
        },
        () => {
          if (live) setHasReminders(null);
        },
      );
    };
    refresh();
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") refresh();
    });
    return () => {
      live = false;
      sub.remove();
    };
  }, [refreshKey]);
  const label = hasReminders
    ? "Manage capacity reminders"
    : "Set a capacity reminder";
  return today ? (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={open}
      style={({ pressed }) => [
        styles.todayAction,
        styles.iconAction,
        pressed && styles.actionPressed,
      ]}
    >
      <TodaySymbol name="bell" />
      <Text style={styles.todayActionText}>{label}</Text>
    </Pressable>
  ) : (
    <TextAction label={label} onPress={open} />
  );
}

const styles = StyleSheet.create({
  todayAction: {
    minHeight: 48,
    justifyContent: "center",
    paddingVertical: spacing.xs,
    flexShrink: 1,
  },
  iconAction: {
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
  },
  todayActionText: {
    color: colors.action,
    fontFamily: fonts.strong,
    fontSize: 14,
    flexShrink: 1,
  },
  actionPressed: { opacity: 0.75 },
  backdrop: {
    flex: 1,
    justifyContent: "flex-end",
    backgroundColor: "rgba(0,0,0,0.45)",
  },
  sheet: {
    maxHeight: "94%",
    backgroundColor: colors.canvas,
    borderTopLeftRadius: radius.card,
    borderTopRightRadius: radius.card,
    paddingTop: spacing.base,
  },
  content: { gap: spacing.md, paddingBottom: spacing.base },
});
