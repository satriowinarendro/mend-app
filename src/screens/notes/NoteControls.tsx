import React, { useEffect, useState } from "react";
import { SymbolView } from "expo-symbols";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { FormTextInput as TextInput } from "../../components/layout";
import { Body, TextAction, ActionButton } from "../../components/ui";
import { colors, fonts, radius, spacing } from "../../theme";
import { listNoteTags } from "../../storage/noteRepository";
import { validNoteDateRange } from "./notePresentation";

export type NoteMode = "all" | "pinned" | "linked" | "journal";

export interface NoteFilters {
  from: string;
  through: string;
  tag: string;
}

export const emptyNoteFilters: NoteFilters = { from: "", through: "", tag: "" };

export function NoteChip({
  label,
  selected = false,
  onPress,
  accessibilityLabel,
}: {
  label: string;
  selected?: boolean;
  onPress: () => void;
  accessibilityLabel?: string;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ selected }}
      onPress={onPress}
      style={({ pressed }) => [styles.chipTarget, pressed && styles.pressed]}
    >
      <View style={[styles.chip, selected && styles.chipSelected]}>
        <Text style={[styles.chipText, selected && styles.chipSelectedText]}>
          {label}
        </Text>
      </View>
    </Pressable>
  );
}

export function NoteSearch({
  value,
  onChange,
  archived,
  count,
}: {
  value: string;
  onChange: (value: string) => void;
  archived: boolean;
  count?: number;
}) {
  const [focused, setFocused] = useState(false);
  const active = focused || !!value;
  return (
    <View style={[styles.search, active && styles.searchFocused]}>
      <View
        importantForAccessibility="no-hide-descendants"
        accessibilityElementsHidden
      >
        <SymbolView
          name={{ ios: "magnifyingglass", android: "search", web: "search" }}
          size={22}
          tintColor={active ? colors.action : colors.muted}
        />
      </View>
      <TextInput
        accessibilityLabel={archived ? "Search archived notes" : "Search notes"}
        placeholder={
          archived
            ? "Search archived notes"
            : count
              ? `Search ${count} notes`
              : "Search text or tags"
        }
        placeholderTextColor={colors.muted}
        autoCapitalize="none"
        maxLength={200}
        autoCorrect={false}
        returnKeyType="search"
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        value={value}
        onChangeText={onChange}
        style={styles.searchInput}
      />
      {value ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Clear search"
          onPress={() => onChange("")}
          style={({ pressed }) => [
            styles.iconTarget,
            pressed && styles.pressed,
          ]}
        >
          <SymbolView
            name={{ ios: "xmark", android: "close", web: "close" }}
            size={18}
            tintColor={colors.muted}
            accessible={false}
          />
        </Pressable>
      ) : null}
    </View>
  );
}

export function NoteFilterPanel({
  initial,
  onApply,
  onCancel,
}: {
  initial: NoteFilters;
  onApply: (filters: NoteFilters) => void;
  onCancel: () => void;
}) {
  const [draft, setDraft] = useState(initial);
  const [error, setError] = useState("");
  const [tags, setTags] = useState<string[]>([]);

  useEffect(() => {
    let active = true;
    void listNoteTags().then(
      (values) => {
        if (active) setTags(values);
      },
      () => {
        /* A typed tag still works if suggestions cannot be read. */
      },
    );
    return () => {
      active = false;
    };
  }, []);

  function apply() {
    const next = {
      from: draft.from.trim(),
      through: draft.through.trim(),
      tag: draft.tag.trim(),
    };
    const problem = validNoteDateRange(next.from, next.through);
    if (problem) {
      setError(problem);
      return;
    }
    onApply(next);
  }

  const matchingTags = tags
    .filter(
      (tag) =>
        !draft.tag ||
        tag.toLocaleLowerCase().includes(draft.tag.toLocaleLowerCase()),
    )
    .slice(0, 6);

  return (
    <View style={styles.panel}>
      <Text style={styles.panelTitle}>Filter notes</Text>
      <View style={styles.field}>
        <Text style={styles.label}>From date</Text>
        <TextInput
          accessibilityLabel="From date"
          value={draft.from}
          onChangeText={(from) => setDraft((current) => ({ ...current, from }))}
          maxLength={10}
          placeholder="YYYY-MM-DD"
          placeholderTextColor={colors.muted}
          autoCapitalize="none"
          style={styles.input}
        />
      </View>
      <View style={styles.field}>
        <Text style={styles.label}>Through date</Text>
        <TextInput
          accessibilityLabel="Through date"
          value={draft.through}
          onChangeText={(through) =>
            setDraft((current) => ({ ...current, through }))
          }
          maxLength={10}
          placeholder="YYYY-MM-DD"
          placeholderTextColor={colors.muted}
          autoCapitalize="none"
          style={styles.input}
        />
      </View>
      <View style={styles.field}>
        <Text style={styles.label}>Tag</Text>
        <TextInput
          accessibilityLabel="Filter by tag"
          value={draft.tag}
          onChangeText={(tag) => setDraft((current) => ({ ...current, tag }))}
          maxLength={80}
          placeholder="Enter a tag"
          placeholderTextColor={colors.muted}
          style={styles.input}
        />
        {matchingTags.length ? (
          <View style={styles.wrap}>
            {matchingTags.map((tag) => (
              <NoteChip
                key={tag}
                label={tag}
                selected={draft.tag === tag}
                onPress={() => setDraft((current) => ({ ...current, tag }))}
              />
            ))}
          </View>
        ) : null}
      </View>
      {error ? (
        <Body accessibilityLiveRegion="polite" style={styles.error}>
          {error}
        </Body>
      ) : null}
      <ActionButton label="Apply filters" onPress={apply} />
      <TextAction label="Cancel" onPress={onCancel} />
    </View>
  );
}

const styles = StyleSheet.create({
  pressed: { opacity: 0.7 },
  chipTarget: { minHeight: 48, justifyContent: "center" },
  chip: {
    minHeight: 38,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    justifyContent: "center",
    borderRadius: 28,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  chipSelected: { backgroundColor: colors.action, borderColor: colors.action },
  chipText: { color: colors.muted, fontFamily: fonts.strong, fontSize: 15 },
  chipSelectedText: { color: colors.onAction },
  search: {
    minHeight: 52,
    paddingLeft: spacing.md,
    paddingRight: spacing.xs,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.control,
    borderCurve: "continuous",
    backgroundColor: colors.surface,
  },
  searchFocused: { borderColor: colors.focus, borderWidth: 2 },
  searchInput: {
    flex: 1,
    minWidth: 0,
    minHeight: 48,
    paddingVertical: spacing.sm,
    color: colors.text,
    fontFamily: fonts.body,
    fontSize: 16,
  },
  iconTarget: {
    width: 48,
    minHeight: 48,
    alignItems: "center",
    justifyContent: "center",
  },
  panel: {
    padding: spacing.base,
    gap: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.card,
    borderCurve: "continuous",
    backgroundColor: colors.surface,
  },
  panelTitle: { fontFamily: fonts.strong, fontSize: 19, color: colors.text },
  field: { gap: spacing.xs },
  label: { fontFamily: fonts.strong, fontSize: 15, color: colors.text },
  input: {
    minHeight: 48,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.control,
    fontFamily: fonts.body,
    fontSize: 16,
    color: colors.text,
    backgroundColor: colors.canvas,
  },
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  error: { color: colors.destructive },
});
