import React from "react";
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import {
  FormTextInput as TextInput,
  KeyboardViewport,
  useSheetInsets,
  useSheetScroll,
} from "../../components/layout";
import { ActionButton, Body, Heading, TextAction } from "../../components/ui";
import type {
  CapacityEvent,
  CapacityLevel,
} from "../../features/journal/types";
import { colors, fonts, radius, spacing } from "../../theme";
import { formatJournalDay } from "../journal/JournalNotes";
import { CapacityPicker, capacityLabel } from "./CapacityPicker";
import { formatCapacityTime } from "./capacityTime";

export type CapacitySheetState =
  | { kind: "log" }
  | { kind: "list" }
  | { kind: "inspect" | "edit" | "thought"; event: CapacityEvent }
  | null;

interface Props {
  sheet: CapacitySheetState;
  events: readonly CapacityEvent[];
  busy: boolean;
  error: string | null;
  draft: string;
  thoughtPending: boolean;
  visible: boolean;
  readOnly?: boolean;
  onClose: () => void;
  onCancelSave: () => void;
  onLog: (level: CapacityLevel) => void;
  onInspect: (event: CapacityEvent) => void;
  onEdit: (event: CapacityEvent) => void;
  onCorrect: (event: CapacityEvent, level: CapacityLevel) => void;
  onRemove: (event: CapacityEvent) => void;
  onThought: (event: CapacityEvent) => void;
  onDraft: (text: string) => void;
  onSaveThought: (event: CapacityEvent) => void;
  onRetry: () => void;
}

function eventLabel(event: CapacityEvent) {
  return (
    formatCapacityTime(event.recordedAt, event.zone, event.offsetMinutes) +
    " · " +
    capacityLabel(event.level)
  );
}

export function CapacitySheet({
  sheet,
  events,
  busy,
  error,
  draft,
  thoughtPending,
  visible,
  readOnly,
  onClose,
  onCancelSave,
  onLog,
  onInspect,
  onEdit,
  onCorrect,
  onRemove,
  onThought,
  onDraft,
  onSaveThought,
  onRetry,
}: Props) {
  const insets = useSheetInsets();
  const { attach, onScroll, onScrollBy, getViewport } = useSheetScroll();
  const { width } = useWindowDimensions();
  if (!sheet || !visible) return null;
  const event = "event" in sheet ? sheet.event : null;
  const title =
    sheet.kind === "log"
      ? "My capacity now"
      : sheet.kind === "list"
        ? "My capacity"
        : sheet.kind === "thought"
          ? "Add a thought"
          : sheet.kind === "edit" && event
            ? "Capacity at " +
              formatCapacityTime(
                event.recordedAt,
                event.zone,
                event.offsetMinutes,
              )
            : event
              ? eventLabel(event)
              : "";
  return (
    <Modal
      transparent
      statusBarTranslucent
      navigationBarTranslucent
      animationType="slide"
      visible
      onRequestClose={onClose}
    >
      <KeyboardViewport
        onScrollBy={onScrollBy}
        getViewport={getViewport}
      >
        <View style={[styles.backdrop, insets.backdrop]}>
          <Pressable
            accessibilityLabel="Close capacity sheet"
            accessibilityRole="button"
            onPress={onClose}
            style={StyleSheet.absoluteFill}
          />
          <View accessibilityViewIsModal style={[styles.sheet, insets.sheet]}>
            <View style={styles.handle} accessible={false} />
            <ScrollView
              ref={attach}
              onScroll={onScroll}
              scrollEventThrottle={16}
              contentContainerStyle={[
                styles.content,
                width <= 359 && styles.compactContent,
              ]}
              keyboardShouldPersistTaps="handled"
              contentInsetAdjustmentBehavior="never"
            >
              <View style={styles.header}>
                <Heading>{title}</Heading>
                <TextAction label="Close" onPress={onClose} />
              </View>
              {sheet.kind === "log" ? (
                <>
                  <Body>How much energy do you have right now?</Body>
                  <CapacityPicker mode="sheet" onSelect={onLog} />
                  <Body>One tap saves an entry in today’s journal.</Body>
                  <TextAction label="Skip" onPress={onClose} />
                </>
              ) : null}
              {sheet.kind === "list" ? (
                <>
                  {events[0] ? (
                    <Body>{formatJournalDay(events[0].day)}</Body>
                  ) : null}
                  {events.map((item) => (
                    <TextAction
                      key={item.id}
                      label={eventLabel(item)}
                      onPress={() => onInspect(item)}
                    />
                  ))}
                </>
              ) : null}
              {sheet.kind === "inspect" && event ? (
                <>
                  <Body>{formatJournalDay(event.day)}</Body>
                  {!readOnly ? (
                    <ActionButton
                      label="Edit this moment"
                      onPress={() => onEdit(event)}
                    />
                  ) : null}
                  <TextAction label="Done" onPress={onClose} />
                </>
              ) : null}
              {sheet.kind === "edit" && event && !readOnly ? (
                <>
                  <Body>
                    Change this entry only. Your writing stays as it is.
                  </Body>
                  <CapacityPicker
                    mode="sheet"
                    selectedLevel={event.level}
                    onSelect={(level) => onCorrect(event, level)}
                  />
                  <ActionButton
                    label="Add a thought"
                    disabled={busy}
                    onPress={() => onThought(event)}
                  />
                  <TextAction
                    label="Remove this moment"
                    onPress={() => onRemove(event)}
                    disabled={busy}
                  />
                </>
              ) : null}
              {sheet.kind === "thought" && event && !readOnly ? (
                <>
                  <Body>{eventLabel(event)}</Body>
                  <Text style={styles.label}>Write in your journal</Text>
                  <TextInput
                    accessibilityLabel="Write in your journal"
                    multiline
                    numberOfLines={4}
                    editable={!thoughtPending}
                    placeholder="What’s on your mind?"
                    placeholderTextColor={colors.muted}
                    value={draft}
                    onChangeText={onDraft}
                    style={styles.input}
                  />
                  <ActionButton
                    label="Save to journal"
                    disabled={busy || thoughtPending}
                    onPress={() => onSaveThought(event)}
                  />
                  {!error ? (
                    <TextAction label="Skip" onPress={onClose} />
                  ) : null}
                </>
              ) : null}
              {error ? (
                <View>
                  <Body accessibilityLiveRegion="polite">{error}</Body>
                  <TextAction label="Retry" onPress={onRetry} disabled={busy} />
                  <TextAction label="Cancel save" onPress={onCancelSave} />
                </View>
              ) : null}
            </ScrollView>
          </View>
        </View>
      </KeyboardViewport>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: "flex-end",
    backgroundColor: "rgba(23,60,56,0.35)",
  },
  sheet: {
    maxHeight: "90%",
    backgroundColor: colors.canvas,
    borderTopLeftRadius: radius.card,
    borderTopRightRadius: radius.card,
    borderCurve: "continuous",
    paddingTop: spacing.sm,
  },
  handle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.border,
    alignSelf: "center",
  },
  content: { padding: spacing.lg, gap: spacing.base },
  compactContent: { paddingHorizontal: 14 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    flexWrap: "wrap",
    gap: spacing.sm,
  },
  label: { fontFamily: fonts.strong, fontSize: 16, color: colors.text },
  input: {
    minHeight: 112,
    textAlignVertical: "top",
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.control,
    backgroundColor: colors.surface,
    padding: spacing.md,
    fontFamily: fonts.body,
    fontSize: 17,
    color: colors.text,
  },
});
