import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Alert,
  AppState,
  FlatList,
  Pressable,
  StyleSheet,
  Switch,
  Text,
  View,
} from "react-native";
import { SafeAreaFrame } from "../../components/layout";
import { SymbolView, type SymbolViewProps } from "expo-symbols";
import {
  Stack,
  useFocusEffect,
  usePreventRemove,
  useRouter,
} from "expo-router";
import {
  ActionButton,
  Body,
  Card,
  Heading,
  Screen,
  TextAction,
} from "../../components/ui";
import { localClock } from "../../features/today/rules";
import type {
  NoteCommand,
  NoteDetail,
  NotePlanLink,
} from "../../features/notes/types";
import {
  applyNoteCommand,
  listLinkablePlans,
  listNotePlans,
  NoteConflict,
  readNoteDetail,
} from "../../storage/noteRepository";
import type { EditorGuard } from "../plans/PlanEditor";
import { colors, fonts, radius, spacing } from "../../theme";
import { NoteEditor } from "./NoteEditor";
import { useNoteCommand } from "./useNoteCommand";

const clearGuard: EditorGuard = { dirty: false, busy: false };

export function useNoteExit() {
  const router = useRouter();
  const [guard, setGuard] = useState(clearGuard);
  const disablePrevention = usePreventRemove(
    guard.dirty || guard.busy,
    ({ repeat }) => {
      if (guard.busy) return;
      Alert.alert(
        "Discard changes?",
        "Your unsaved changes will be lost.",
        [
          { text: "Keep editing", style: "cancel" },
          {
            text: "Discard changes",
            style: "destructive",
            onPress: () => {
              setGuard(clearGuard);
              repeat();
            },
          },
        ],
        { cancelable: true },
      );
    },
  );
  const close = useCallback(() => {
    setGuard(clearGuard);
    disablePrevention();
    if (router.canGoBack()) router.back();
    else router.replace("/notes");
  }, [disablePrevention, router]);
  return { close, setGuard };
}

export function NoteCaptureView() {
  const { close, setGuard } = useNoteExit();
  const [clock] = useState(() => localClock(new Date()));
  return (
    <>
      <Stack.Screen options={{ title: "Save a note" }} />
      <NoteEditor
        day={clock.day}
        zone={clock.zone}
        onSaved={close}
        cancel={close}
        onGuardChange={setGuard}
      />
    </>
  );
}

type IconName = "link" | "plus" | "pin" | "back" | "next";
const icons: Record<IconName, SymbolViewProps["name"]> = {
  link: { ios: "clock", android: "schedule", web: "schedule" },
  plus: { ios: "plus", android: "add", web: "add" },
  pin: { ios: "pin", android: "push_pin", web: "push_pin" },
  back: { ios: "arrow.left", android: "arrow_back", web: "arrow_back" },
  next: {
    ios: "chevron.right",
    android: "chevron_right",
    web: "chevron_right",
  },
};

function Icon({
  name,
  color = colors.action,
}: {
  name: IconName;
  color?: string;
}) {
  return (
    <SymbolView
      name={icons[name]}
      size={22}
      tintColor={color}
      accessible={false}
      importantForAccessibility="no"
    />
  );
}

function ActionRow({
  title,
  subtitle,
  icon,
  onPress,
  disabled = false,
}: {
  title: string;
  subtitle: string;
  icon: IconName;
  onPress: () => void;
  disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityHint={subtitle}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.row,
        pressed && styles.pressed,
        disabled && styles.disabled,
      ]}
    >
      <View style={styles.iconBox}>
        <Icon name={icon} />
      </View>
      <View style={styles.rowText}>
        <Text style={styles.label}>{title}</Text>
        <Text style={styles.meta}>{subtitle}</Text>
      </View>
      <Icon name="next" color={colors.muted} />
    </Pressable>
  );
}

function NoteToggle({
  label,
  checked,
  disabled,
  icon,
  onPress,
}: {
  label: string;
  checked: boolean;
  disabled: boolean;
  icon?: IconName;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{ checked, disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.toggle, pressed && styles.pressed]}
    >
      <View style={styles.toggleLabel}>
        {icon ? <Icon name={icon} /> : null}
        <Text style={styles.label}>{label}</Text>
      </View>
      <View
        pointerEvents="none"
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        <Switch
          accessible={false}
          value={checked}
          trackColor={{ true: colors.action, false: colors.border }}
        />
      </View>
    </Pressable>
  );
}

function dateLabel(day: string) {
  return new Intl.DateTimeFormat(undefined, {
    month: "long",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(day + "T12:00:00Z"));
}

function LinkPicker({
  noteId,
  onChoose,
  onCancel,
  busy,
}: {
  noteId: string;
  onChoose: (plan: NotePlanLink) => void;
  onCancel: () => void;
  busy: boolean;
}) {
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<{
    noteId: string;
    attempt: number;
    plans: NotePlanLink[] | null;
    failed: boolean;
  } | null>(null);
  useEffect(() => {
    let active = true;
    void listLinkablePlans(noteId).then(
      (items) => {
        if (active) setResult({ noteId, attempt, plans: items, failed: false });
      },
      () => {
        if (active) setResult({ noteId, attempt, plans: null, failed: true });
      },
    );
    return () => {
      active = false;
    };
  }, [noteId, attempt]);
  const current =
    result?.noteId === noteId && result.attempt === attempt ? result : null;
  const plans = current?.plans ?? null;
  const failed = current?.failed ?? false;
  return (
    <FlatList
      data={plans ?? []}
      keyExtractor={(item) => item.planId}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
      ListHeaderComponent={
        <View style={styles.section}>
          <Heading>Link to a plan</Heading>
          <Body>Choose an existing plan.</Body>
          {failed ? (
            <TextAction
              label="Retry"
              onPress={() => setAttempt((value) => value + 1)}
            />
          ) : null}
          {!plans && !failed ? <Body>Loading plans…</Body> : null}
        </View>
      }
      ListEmptyComponent={
        plans && !failed ? <Body>No available plans to link.</Body> : undefined
      }
      renderItem={({ item }) => (
        <ActionRow
          title={item.title}
          subtitle={
            item.recurring
              ? "Repeating plan"
              : item.day
                ? dateLabel(item.day)
                : "Later"
          }
          icon="link"
          disabled={busy}
          onPress={() => onChoose(item)}
        />
      )}
      ListFooterComponent={
        <TextAction label="Cancel" disabled={busy} onPress={onCancel} />
      }
    />
  );
}

export function NoteDetailView({
  id,
  matches,
}: {
  id?: string;
  matches?: number;
}) {
  const router = useRouter();
  const { close, setGuard } = useNoteExit();
  const command = useNoteCommand();
  const [attempt, setAttempt] = useState(0);
  const [note, setNote] = useState<NoteDetail | null>(null);
  const [plans, setPlans] = useState<NotePlanLink[]>([]);
  const [loadedId, setLoadedId] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [mode, setMode] = useState<"detail" | "edit" | "link">("detail");
  const [foreground, setForeground] = useState(
    () =>
      AppState.currentState !== "background" &&
      AppState.currentState !== "inactive",
  );
  const inFlight = useRef(false);
  const request = useRef(0);
  const validId =
    typeof id === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);

  useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) =>
      setForeground(state === "active"),
    );
    return () => subscription.remove();
  }, []);

  useFocusEffect(
    useCallback(() => {
      void attempt;
      if (!validId || !id || !foreground) return;
      const sequence = ++request.current;
      setFailed(false);
      void Promise.all([readNoteDetail(id), listNotePlans(id)]).then(
        ([value, links]) => {
          if (request.current !== sequence) return;
          setNote(value);
          setPlans(links);
          setLoadedId(id);
        },
        () => {
          if (request.current === sequence) setFailed(true);
        },
      );
      return () => {
        request.current++;
      };
    }, [id, validId, foreground, attempt]),
  );

  async function run(type: NoteCommand["type"], planId?: string) {
    if (!note || inFlight.current) return;
    let action: NoteCommand;
    const base = { id: "", noteId: note.id, expectedRevision: note.revision };
    if (type === "pin") action = { ...base, type, pinned: !note.pinned };
    else if (type === "showOnToday")
      action = { ...base, type, enabled: !note.showOnToday };
    else if (type === "archive" || type === "restore")
      action = { ...base, type };
    else if (planId) action = { ...base, type, planId };
    else return;
    inFlight.current = true;
    setBusy(true);
    setError("");
    try {
      const updated = await command(action, (intentId) =>
        applyNoteCommand({ ...action, id: intentId }),
      );
      setNote(updated);
      setMode("detail");
      setAttempt((value) => value + 1);
    } catch (cause) {
      if (cause instanceof NoteConflict) {
        setNote(cause.current);
        setMode("detail");
        setError(
          "This note changed elsewhere. Review the current version and try again.",
        );
        setAttempt((value) => value + 1);
      } else {
        setError("The change could not be saved. Please try again.");
      }
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  const backLabel =
    matches === undefined
      ? "Back"
      : matches + (matches === 1 ? " match" : " matches");
  const screen = !validId ? (
    <Screen>
      <Heading>Note unavailable</Heading>
      <ActionButton label="Back" onPress={close} />
    </Screen>
  ) : failed && loadedId !== id ? (
    <Screen>
      <Heading>Note unavailable</Heading>
      <Body accessibilityLiveRegion="polite">
        The note could not be loaded.
      </Body>
      <ActionButton
        label="Retry"
        onPress={() => setAttempt((value) => value + 1)}
      />
      <TextAction label="Back" onPress={close} />
    </Screen>
  ) : loadedId !== id ? (
    <Screen>
      <Body>Loading note…</Body>
    </Screen>
  ) : !note || note.kind !== "ordinary" ? (
    <Screen>
      <Heading>Note unavailable</Heading>
      <Body>This note could not be found.</Body>
      <ActionButton label="Back" onPress={close} />
    </Screen>
  ) : mode === "edit" ? (
    <NoteEditor
      key={note.id}
      initial={note}
      day={note.day}
      zone={note.zone}
      onSaved={(updated) => {
        setNote(updated);
        setMode("detail");
        setAttempt((value) => value + 1);
      }}
      cancel={() => setMode("detail")}
      onGuardChange={setGuard}
    />
  ) : mode === "link" ? (
    <View style={styles.root}>
      {error ? <Body accessibilityLiveRegion="polite">{error}</Body> : null}
      <LinkPicker
        noteId={note.id}
        busy={busy}
        onChoose={(plan) => void run("link", plan.planId)}
        onCancel={() => {
          setError("");
          setMode("detail");
        }}
      />
    </View>
  ) : (
    <Screen>
      <View style={styles.header}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={backLabel}
          onPress={close}
          style={({ pressed }) => [
            styles.headerButton,
            pressed && styles.pressed,
          ]}
        >
          <Icon name="back" />
          <Text style={styles.headerText}>{backLabel}</Text>
        </Pressable>
        {!note.archived ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Edit"
            disabled={busy}
            onPress={() => {
              setError("");
              setMode("edit");
            }}
            style={({ pressed }) => [
              styles.headerButton,
              pressed && styles.pressed,
            ]}
          >
            <Text style={styles.headerText}>Edit</Text>
          </Pressable>
        ) : null}
      </View>
      <Heading>{note.title?.trim() || "Note"}</Heading>
      <Body style={styles.meta}>
        {[
          dateLabel(note.day),
          ...(note.category ? [note.category] : []),
          ...note.tags.filter((tag) => tag !== note.category),
        ].join(" · ")}
      </Body>
      <Card style={styles.paper}>
        <Text selectable style={styles.prose}>
          {note.body}
        </Text>
      </Card>
      {error ? <Body accessibilityLiveRegion="polite">{error}</Body> : null}
      {failed ? (
        <TextAction
          label="Retry refresh"
          onPress={() => setAttempt((value) => value + 1)}
        />
      ) : null}
      {note.archived ? (
        <ActionButton
          label="Restore note"
          disabled={busy}
          onPress={() => void run("restore")}
        />
      ) : (
        <>
          <NoteToggle
            label="Pin this note"
            checked={note.pinned}
            disabled={busy}
            icon="pin"
            onPress={() => void run("pin")}
          />
          {note.pinned ? (
            <NoteToggle
              label="Show on Today"
              checked={note.showOnToday}
              disabled={busy}
              onPress={() => void run("showOnToday")}
            />
          ) : (
            <Body style={styles.meta}>
              Pin first, then choose “Show on Today”.
            </Body>
          )}
          <View style={styles.section}>
            <Text accessibilityRole="header" style={styles.sectionTitle}>
              Use this note
            </Text>
            <ActionRow
              title="Link to a plan"
              subtitle="Choose an existing plan"
              icon="link"
              disabled={busy}
              onPress={() => {
                setError("");
                setMode("link");
              }}
            />
            <ActionRow
              title="Plan from this note"
              subtitle="Create a new plan"
              icon="plus"
              disabled={busy}
              onPress={() =>
                router.push({
                  pathname: "/capture/[kind]",
                  params: { kind: "plan", sourceNoteId: note.id },
                })
              }
            />
          </View>
          {plans.length ? (
            <View style={styles.section}>
              <Text accessibilityRole="header" style={styles.sectionTitle}>
                Linked plans
              </Text>
              {plans.map((plan) => (
                <View key={plan.planId} style={styles.linkRow}>
                  <View style={styles.rowText}>
                    <TextAction
                      label={plan.title}
                      onPress={() =>
                        router.push({
                          pathname: "/plan/[ref]",
                          params: { ref: plan.ref },
                        })
                      }
                    />
                  </View>
                  <TextAction
                    label="Unlink"
                    disabled={busy}
                    onPress={() => void run("unlink", plan.planId)}
                  />
                </View>
              ))}
            </View>
          ) : null}
          <View style={styles.archiveAction}>
            <TextAction
              label="Archive note"
              disabled={busy}
              onPress={() =>
                Alert.alert(
                  "Archive note?",
                  "You can restore it from Archive.",
                  [
                    { text: "Cancel", style: "cancel" },
                    { text: "Archive", onPress: () => void run("archive") },
                  ],
                  { cancelable: true },
                )
              }
            />
          </View>
        </>
      )}
    </Screen>
  );
  return (
    <SafeAreaFrame
      edges={["top", "left", "right", "bottom"]}
      style={styles.root}
    >
      <Stack.Screen options={{ headerShown: false }} />
      <View
        style={[styles.root, !foreground && styles.hidden]}
        accessibilityElementsHidden={!foreground}
        importantForAccessibility={foreground ? "auto" : "no-hide-descendants"}
      >
        {screen}
      </View>
      {!foreground ? (
        <Screen>
          <Body>Note hidden while Mend is in the background.</Body>
        </Screen>
      ) : null}
    </SafeAreaFrame>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.canvas },
  archiveAction: { alignSelf: "center", marginTop: spacing.xl },
  hidden: { display: "none" },
  content: {
    padding: spacing.lg,
    paddingBottom: spacing.xl,
    gap: spacing.base,
  },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  headerButton: {
    minHeight: 48,
    minWidth: 48,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  headerText: { fontFamily: fonts.strong, color: colors.action, fontSize: 16 },
  meta: {
    color: colors.muted,
    fontFamily: fonts.body,
    fontSize: 16,
    lineHeight: 24,
  },
  paper: { padding: spacing.lg },
  prose: {
    color: colors.text,
    fontFamily: fonts.heading,
    fontSize: 20,
    lineHeight: 30,
  },
  toggle: {
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
  },
  toggleLabel: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
  },
  label: {
    color: colors.text,
    fontFamily: fonts.strong,
    fontSize: 16,
    flexShrink: 1,
  },
  section: { gap: spacing.md },
  sectionTitle: { color: colors.text, fontFamily: fonts.strong, fontSize: 20 },
  row: {
    minHeight: 68,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  iconBox: {
    width: 44,
    height: 44,
    borderRadius: radius.control,
    backgroundColor: colors.mint,
    alignItems: "center",
    justifyContent: "center",
  },
  rowText: { flex: 1, gap: spacing.xs },
  linkRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  pressed: { opacity: 0.75 },
  disabled: { opacity: 0.55 },
});
