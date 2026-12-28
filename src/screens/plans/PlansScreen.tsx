import React, { useCallback, useEffect, useMemo, useState } from "react";
import { FlatList, Pressable, StyleSheet, Text, View } from "react-native";
import {
  ActionButton,
  Body,
  Card,
  Heading,
  TextAction,
} from "../../components/ui";
import type { PlanDay, PlanItem } from "../../features/plans/types";
import { requirePlanDay } from "../../features/plans/rules";
import { colors, fonts, radius, spacing } from "../../theme";
import {
  formatDay,
  formatTime,
  repeatLabel,
  shiftDay,
} from "./planPresentation";

export interface PlansScreenProps {
  today: string;
  initialDay?: string;
  refreshKey?: number;
  readDay: (day: string) => Promise<PlanDay>;
  openPlan: (ref: string) => void;
  createPlan: (day: string) => void;
}

type Row =
  | { kind: "heading"; key: string; label: string; count?: number }
  | {
      kind: "plan";
      key: string;
      item: PlanItem;
      context?: "routine" | "open" | "done";
    }
  | { kind: "empty"; key: string; label: string };

function sorted(items: PlanItem[]): PlanItem[] {
  return items
    .map((item, index) => ({ item, index }))
    .sort(
      (a, b) =>
        Number(b.item.promise) - Number(a.item.promise) || a.index - b.index,
    )
    .map(({ item }) => item);
}

function buildRows(day: PlanDay, routines: boolean, showDone: boolean): Row[] {
  const rows: Row[] = [];
  function addPlans(
    items: PlanItem[],
    section: string,
    context?: "routine" | "open" | "done",
  ) {
    for (const item of items) {
      rows.push({ kind: "plan", key: section + ":" + item.ref, item, context });
    }
  }
  function section(
    label: string,
    items: PlanItem[],
    context?: "routine" | "open" | "done",
  ) {
    if (!items.length) return;
    rows.push({
      kind: "heading",
      key: "heading:" + label,
      label,
      count: items.length,
    });
    addPlans(sorted(items), label, context);
  }
  if (routines) {
    section("Repeating plans", day.routines, "routine");
    if (!day.routines.length)
      rows.push({
        kind: "empty",
        key: "empty",
        label: "No repeating plans yet.",
      });
    return rows;
  }

  const open = day.items.filter((item) => item.outcome === null);
  const times = [...new Set(open.map((item) => item.time))].sort((a, b) =>
    a === null ? 1 : b === null ? -1 : a - b,
  );
  for (const time of times) {
    section(
      time === null ? "Anytime" : formatTime(time),
      open.filter((item) => item.time === time),
    );
  }
  section("Still open", day.earlierOpen, "open");
  section(
    "Later",
    day.later.filter((item) => item.outcome === null),
  );
  const done = [...day.items, ...day.later].filter(
    (item) => item.outcome !== null,
  );
  if (done.length) {
    rows.push({
      kind: "heading",
      key: "heading:Done",
      label: "Done",
      count: done.length,
    });
    if (showDone) addPlans(done, "Done", "done");
  }
  if (!open.length && !day.earlierOpen.length && !done.length) {
    rows.unshift({
      kind: "empty",
      key: "empty",
      label: "No plans for this day.",
    });
  }
  return rows;
}

function PlanRow({
  item,
  context,
  onPress,
}: {
  item: PlanItem;
  context?: "routine" | "open" | "done";
  onPress: () => void;
}) {
  const meta = [
    item.promise ? "Promised" : "",
    context === "routine" ? repeatLabel(item.weekdays) : "",
    context === "open" && item.day ? formatDay(item.day) : "",
    context === "done" ? outcomeLabel(item.outcome) : "",
    item.timeNeedsReview ? "Time needs review" : "",
    item.fixedZone &&
    item.fixedZone !== Intl.DateTimeFormat().resolvedOptions().timeZone
      ? item.fixedZone
      : "",
  ]
    .filter(Boolean)
    .join(" · ");
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={item.title + (meta ? ", " + meta : "")}
      accessibilityHint="Open plan details"
      onPress={onPress}
      style={({ pressed }) => [styles.plan, pressed && styles.pressed]}
    >
      <View
        style={[styles.marker, item.promise && styles.promiseMarker]}
        accessible={false}
      >
        <Text style={[styles.markerText, item.promise && styles.promiseText]}>
          {item.promise ? "♡" : item.weekdays.length ? "↻" : "◷"}
        </Text>
      </View>
      <View style={styles.planText}>
        <Text style={styles.planTitle}>{item.title}</Text>
        {meta ? <Text style={styles.meta}>{meta}</Text> : null}
      </View>
      <Text accessible={false} style={styles.chevron}>
        ›
      </Text>
    </Pressable>
  );
}

export function outcomeLabel(outcome: PlanItem["outcome"]): string {
  switch (outcome) {
    case "kept":
      return "Kept";
    case "changed":
      return "Changed";
    case "missed":
      return "Missed";
    case "cancelled":
      return "Cancelled";
    default:
      return "";
  }
}

export function PlansScreen({
  today,
  initialDay,
  refreshKey,
  readDay,
  openPlan,
  createPlan,
}: PlansScreenProps) {
  const [day, setDay] = useState(() => {
    try {
      return initialDay ? requirePlanDay(initialDay) : today;
    } catch {
      return today;
    }
  });
  const [routines, setRoutines] = useState(false);
  const [showDone, setShowDone] = useState(false);
  const [result, setResult] = useState<{ day: string; value: PlanDay } | null>(
    null,
  );
  const [errorKey, setErrorKey] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const requestKey = JSON.stringify([day, refreshKey, attempt]);
  const error = errorKey === requestKey;
  useEffect(() => {
    let active = true;
    void readDay(day).then(
      (value) => {
        if (active) setResult({ day, value });
      },
      () => {
        if (active) setErrorKey(requestKey);
      },
    );
    return () => {
      active = false;
    };
  }, [day, readDay, requestKey]);
  const value = result?.day === day ? result.value : null;
  const rows = useMemo(
    () => (value ? buildRows(value, routines, showDone) : []),
    [value, routines, showDone],
  );
  const changeDay = useCallback((next: string) => {
    setDay(next);
    setShowDone(false);
    setErrorKey(null);
  }, []);
  function renderRow({ item: row }: { item: Row }) {
    if (row.kind === "plan")
      return (
        <PlanRow
          item={row.item}
          context={row.context}
          onPress={() => openPlan(row.item.ref)}
        />
      );
    if (row.kind === "empty")
      return (
        <Card>
          <Body>{row.label}</Body>
          <Body>Keep a one-time plan or a repeating routine here.</Body>
        </Card>
      );
    const label = row.label + (row.count ? " · " + row.count : "");
    if (row.label === "Done") {
      return (
        <TextAction
          label={(showDone ? "Hide " : "Show ") + label}
          onPress={() => setShowDone(!showDone)}
        />
      );
    }
    return (
      <View style={styles.sectionHeader}>
        <Text accessibilityRole="header" style={styles.sectionTitle}>
          {row.label}
        </Text>
        {row.count && row.count > 1 ? (
          <Text style={styles.meta}>{row.count} plans</Text>
        ) : null}
      </View>
    );
  }
  return (
    <FlatList
      style={styles.screen}
      contentContainerStyle={styles.content}
      contentInsetAdjustmentBehavior="automatic"
      data={rows}
      keyExtractor={(row) => row.key}
      renderItem={renderRow}
      ListHeaderComponent={
        <View style={styles.header}>
          <View style={styles.titleRow}>
            <Heading>{routines ? "Routines" : "Plans"}</Heading>
            <TextAction
              label={routines ? "Plans" : "Routines"}
              onPress={() => setRoutines(!routines)}
            />
          </View>
          {!routines ? (
            <View style={styles.dateBar}>
              <DayArrow
                label="Previous day"
                symbol="‹"
                onPress={() => changeDay(shiftDay(day, -1))}
              />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Go to today"
                accessibilityValue={{ text: formatDay(day) }}
                onPress={() => changeDay(today)}
                style={styles.dateCenter}
              >
                <Text style={styles.dateText}>
                  {day === today ? "Today, " : ""}
                  {formatDay(day)}
                </Text>
              </Pressable>
              <DayArrow
                label="Next day"
                symbol="›"
                onPress={() => changeDay(shiftDay(day, 1))}
              />
            </View>
          ) : (
            <Body>Manage repeating plans and their future occurrences.</Body>
          )}
          {error ? (
            <Card>
              <Body accessibilityLiveRegion="polite">
                Plans could not be loaded.
              </Body>
              <ActionButton
                label="Retry"
                onPress={() => setAttempt((n) => n + 1)}
              />
            </Card>
          ) : null}
          {!value && !error ? <Body>Loading plans…</Body> : null}
          {value?.catchUpPending ? (
            <TextAction
              label="Load earlier promises"
              onPress={() => setAttempt((n) => n + 1)}
            />
          ) : null}
        </View>
      }
      ListFooterComponent={
        <ActionButton label="Plan something" onPress={() => createPlan(day)} />
      }
    />
  );
}

function DayArrow({
  label,
  symbol,
  onPress,
}: {
  label: string;
  symbol: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [styles.arrow, pressed && styles.pressed]}
    >
      <Text accessible={false} style={styles.arrowText}>
        {symbol}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.canvas },
  content: { padding: spacing.lg, paddingBottom: spacing.xl, gap: spacing.md },
  header: { gap: spacing.base },
  titleRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    flexWrap: "wrap",
  },
  dateBar: {
    backgroundColor: colors.mint,
    borderRadius: radius.card,
    flexDirection: "row",
    alignItems: "center",
  },
  dateCenter: {
    flex: 1,
    minHeight: 48,
    justifyContent: "center",
    alignItems: "center",
    paddingVertical: spacing.sm,
  },
  arrow: {
    minWidth: 48,
    minHeight: 48,
    alignItems: "center",
    justifyContent: "center",
  },
  arrowText: { color: colors.action, fontSize: 28 },
  dateText: {
    color: colors.action,
    fontFamily: fonts.strong,
    fontSize: 16,
    textAlign: "center",
  },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    flexWrap: "wrap",
    paddingTop: spacing.sm,
  },
  sectionTitle: { color: colors.text, fontFamily: fonts.strong, fontSize: 20 },
  plan: {
    minHeight: 64,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.card,
    padding: spacing.md,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
  },
  marker: {
    backgroundColor: colors.mint,
    width: 44,
    height: 44,
    borderRadius: radius.control,
    alignItems: "center",
    justifyContent: "center",
  },
  promiseMarker: { backgroundColor: colors.peach },
  markerText: { color: colors.action, fontSize: 24 },
  promiseText: { color: colors.clay },
  planText: { flex: 1, gap: spacing.xs },
  planTitle: { color: colors.text, fontSize: 16, fontFamily: fonts.strong },
  meta: { color: colors.muted, fontSize: 14, fontFamily: fonts.body },
  chevron: { color: colors.muted, fontSize: 24 },
  pressed: { opacity: 0.75 },
});
