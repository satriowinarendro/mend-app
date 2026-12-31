import React, { useEffect, useRef, useState } from "react";
import {
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  View,
  type ViewInstance,
} from "react-native";
import {
  FormTextInput as TextInput,
  KeyboardFlatList,
  SafeAreaFrame,
} from "../components/layout";
import { browsePractices, type Practice } from "../features/practices/catalog";
import { DISCOVERY_KEYS, type DiscoveryKey } from "../features/practices/types";
import { colors, fonts, spacing } from "../theme";
import { PracticeSheet } from "./PracticeSheet";
import { groupLabels, safetyFor, useNow, type M1ScreenProps } from "./M1Shared";

const title = "Browse practices";

export function CatalogScreen({
  state,
  navigate,
  params,
  hasRouteHeader = false,
}: M1ScreenProps) {
  const now = useNow();
  const safety = safetyFor(state, now);
  const [query, setQuery] = useState("");
  const [topic, setTopic] = useState<DiscoveryKey | null>(null);
  const [topicSheetVisible, setTopicSheetVisible] = useState(false);
  const list = useRef<FlatList<Practice>>(null);
  const topicTrigger = useRef<ViewInstance>(null);

  const results = browsePractices(query, safety).filter(
    (practice) => !topic || practice.discoveryGroups.includes(topic),
  );

  useEffect(() => {
    list.current?.scrollToOffset({ offset: 0, animated: false });
  }, [query, topic]);

  const currentTopic = topic ? groupLabels[topic] : "All topics";
  const countLabel = `${results.length} ${results.length === 1 ? "practice" : "practices"}`;

  function openPractice(practice: Practice) {
    navigate("detail", {
      id: practice.id,
      slot: params?.slot,
      returnTo: params?.returnTo,
    });
  }

  function rowCue(practice: Practice) {
    if (
      safety.contactPaused ||
      safety.fullPaused ||
      safety.rest ||
      practice.checkIn.selection === "manual_only"
    )
      return undefined;
    return practice.todayReminder;
  }

  return (
    <SafeAreaFrame edges={["left", "right", "bottom"]} style={styles.page}>
      <KeyboardFlatList
        ref={list}
        style={styles.page}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        data={results}
        keyExtractor={(practice) => practice.id}
        ListHeaderComponent={
          <View style={styles.header}>
            {!hasRouteHeader ? (
              <Text accessibilityRole="header" style={styles.title}>
                {title}
              </Text>
            ) : null}
            <View style={styles.searchGroup}>
              <Text style={styles.label}>Search practices</Text>
              <View style={styles.searchField}>
                <TextInput
                  accessibilityLabel="Search practices"
                  autoCapitalize="none"
                  autoCorrect={false}
                  returnKeyType="search"
                  style={styles.input}
                  value={query}
                  onChangeText={setQuery}
                  placeholder="Search by title"
                  placeholderTextColor={colors.muted}
                />
                {query ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Clear search"
                    onPress={() => setQuery("")}
                    style={({ pressed }) => [
                      styles.clearSearch,
                      pressed && styles.pressed,
                    ]}
                  >
                    <Text accessible={false} style={styles.clearSearchText}>
                      ×
                    </Text>
                  </Pressable>
                ) : null}
              </View>
            </View>
            <View style={styles.topicAndCount}>
              <View style={styles.topicGroup}>
                <Text style={styles.label}>Topic</Text>
                <Pressable
                  ref={topicTrigger}
                  accessibilityRole="button"
                  accessibilityLabel={`Choose topic, current: ${currentTopic}`}
                  accessibilityHint="Opens the topic choices"
                  onPress={() => setTopicSheetVisible(true)}
                  style={({ pressed }) => [
                    styles.topicTrigger,
                    pressed && styles.pressed,
                  ]}
                >
                  <Text style={styles.topicText}>{currentTopic}</Text>
                  <Text
                    accessible={false}
                    importantForAccessibility="no"
                    style={styles.chevron}
                  >
                    ▾
                  </Text>
                </Pressable>
              </View>
              <Text accessibilityLiveRegion="polite" style={styles.count}>
                {countLabel}
              </Text>
            </View>
          </View>
        }
        ItemSeparatorComponent={() => <View style={styles.separator} />}
        ListEmptyComponent={
          <View style={styles.empty}>
            <Text style={styles.emptyText}>
              No practices match these filters.
            </Text>
            {topic ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Clear topic"
                onPress={() => setTopic(null)}
                style={({ pressed }) => [
                  styles.emptyAction,
                  pressed && styles.pressed,
                ]}
              >
                <Text style={styles.emptyActionText}>Clear topic</Text>
              </Pressable>
            ) : null}
          </View>
        }
        renderItem={({ item }) => {
          const cue = rowCue(item);
          return (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={item.label}
              accessibilityHint={
                cue
                  ? `Reminder: ${cue} Open practice details.`
                  : "Opens practice details."
              }
              onPress={() => openPractice(item)}
              style={({ pressed }) => [styles.row, pressed && styles.pressed]}
            >
              <View style={styles.rowCopy}>
                <Text style={styles.rowTitle}>{item.label}</Text>
                {cue ? <Text style={styles.rowCue}>{cue}</Text> : null}
              </View>
              <Text
                accessible={false}
                importantForAccessibility="no"
                style={styles.rowChevron}
              >
                ›
              </Text>
            </Pressable>
          );
        }}
      />
      <PracticeSheet
        title="Choose a topic"
        visible={topicSheetVisible}
        onClose={() => setTopicSheetVisible(false)}
        returnFocusRef={topicTrigger}
      >
        <View style={styles.topicOptions}>
          <TopicOption
            label="All topics"
            selected={topic === null}
            onPress={() => {
              setTopic(null);
              setTopicSheetVisible(false);
            }}
          />
          {DISCOVERY_KEYS.map((key) => (
            <TopicOption
              key={key}
              label={groupLabels[key]}
              selected={topic === key}
              onPress={() => {
                setTopic(key);
                setTopicSheetVisible(false);
              }}
            />
          ))}
        </View>
      </PracticeSheet>
    </SafeAreaFrame>
  );
}

function TopicOption({
  label,
  selected,
  onPress,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected }}
      onPress={onPress}
      style={({ pressed }) => [
        styles.topicOption,
        selected && styles.topicOptionSelected,
        pressed && styles.pressed,
      ]}
    >
      <Text style={styles.topicOptionText}>
        {selected ? "✓ " : ""}
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.canvas },
  content: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.base,
    paddingBottom: 40,
  },
  header: { gap: spacing.base, paddingBottom: spacing.md },
  title: {
    color: colors.text,
    fontFamily: fonts.heading,
    fontSize: 30,
    lineHeight: 40,
  },
  searchGroup: { gap: spacing.xs },
  label: { color: colors.text, fontSize: 14, fontFamily: fonts.strong },
  searchField: {
    minHeight: 48,
    flexDirection: "row",
    alignItems: "stretch",
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    backgroundColor: colors.surface,
    overflow: "hidden",
  },
  input: {
    flex: 1,
    minWidth: 0,
    minHeight: 48,
    paddingHorizontal: 12,
    paddingVertical: 8,
    color: colors.text,
    fontSize: 16,
  },
  clearSearch: {
    minWidth: 48,
    minHeight: 48,
    alignItems: "center",
    justifyContent: "center",
  },
  clearSearchText: {
    color: colors.text,
    fontSize: 28,
    lineHeight: 30,
    fontFamily: fonts.body,
  },
  topicAndCount: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "flex-end",
    columnGap: spacing.sm,
    rowGap: spacing.sm,
  },
  topicGroup: { flexGrow: 1, flexShrink: 1, gap: spacing.xs },
  topicTrigger: {
    minHeight: 48,
    minWidth: 144,
    maxWidth: "100%",
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    paddingHorizontal: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
    backgroundColor: colors.surface,
  },
  topicText: {
    flexShrink: 1,
    color: colors.text,
    fontSize: 16,
    lineHeight: 22,
    fontFamily: fonts.strong,
  },
  chevron: { color: colors.text, fontSize: 18 },
  count: {
    flexShrink: 0,
    color: colors.muted,
    fontSize: 14,
    lineHeight: 20,
    paddingBottom: 13,
  },
  separator: { height: 1, backgroundColor: colors.border, opacity: 0.7 },
  row: {
    width: "100%",
    minHeight: 72,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.md,
    gap: spacing.sm,
    borderRadius: 10,
  },
  rowCopy: { flex: 1, minWidth: 0, gap: spacing.xs },
  rowTitle: {
    color: colors.text,
    fontSize: 16,
    lineHeight: 22,
    fontFamily: fonts.strong,
    flexShrink: 1,
  },
  rowCue: {
    color: colors.muted,
    fontSize: 14,
    lineHeight: 20,
    fontFamily: fonts.body,
    flexShrink: 1,
  },
  rowChevron: { color: colors.muted, fontSize: 28, lineHeight: 32 },
  empty: { gap: spacing.sm, paddingVertical: spacing.base },
  emptyText: {
    color: colors.muted,
    fontSize: 16,
    lineHeight: 24,
    fontFamily: fonts.body,
  },
  emptyAction: {
    minHeight: 48,
    justifyContent: "center",
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    paddingHorizontal: spacing.base,
  },
  emptyActionText: {
    color: colors.text,
    fontSize: 16,
    lineHeight: 22,
    fontFamily: fonts.strong,
  },
  topicOptions: { gap: spacing.sm },
  topicOption: {
    minHeight: 48,
    justifyContent: "center",
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    paddingHorizontal: spacing.base,
    paddingVertical: spacing.sm,
  },
  topicOptionSelected: {
    backgroundColor: colors.mint,
    borderColor: colors.action,
  },
  topicOptionText: {
    color: colors.text,
    fontSize: 16,
    lineHeight: 22,
    fontFamily: fonts.strong,
  },
  pressed: { opacity: 0.78 },
});
