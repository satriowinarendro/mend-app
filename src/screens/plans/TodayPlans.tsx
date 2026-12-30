import React from "react";
import { Image, type ImageSource } from "expo-image";
import { Pressable, StyleSheet, Text, View } from "react-native";
import type {
  PlanGroup,
  TodayPlanProjection,
} from "../../features/plans/projection";
import type { PlanItem } from "../../features/plans/types";
import { colors, fonts, radius, spacing } from "../../theme";
import { groupTimeLabel } from "./planPresentation";
import { TodaySymbol } from "../today/TodayActions";

function planCount(count: number): string {
  return count + (count === 1 ? " plan" : " plans");
}

type PlanActions = {
  openPlan: (ref: string) => void;
  openPlans: (day: string, section?: "open") => void;
};

function HeroPlan({
  item,
  openPlan,
}: {
  item: PlanItem;
  openPlan: PlanActions["openPlan"];
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={item.title + (item.promise ? ", Promised" : "")}
      accessibilityHint="Open plan details"
      onPress={() => openPlan(item.ref)}
      style={({ pressed }) => [styles.heroPlan, pressed && styles.pressed]}
    >
      <Text
        accessible={false}
        style={[styles.symbol, item.promise && styles.promise]}
      >
        {item.promise ? "♡" : item.weekdays.length ? "↻" : "◷"}
      </Text>
      <Text style={styles.planTitle}>{item.title}</Text>
    </Pressable>
  );
}

export function TodayPlanHero({
  group,
  day,
  art,
  openPlan,
  openPlans,
}: PlanActions & { group: PlanGroup; day: string; art: ImageSource }) {
  const first = group.items[0];
  if (!first) return null;
  return (
    <View style={styles.hero}>
      <View style={styles.heroContent}>
        <Text style={styles.eyebrow}>Up next</Text>
        <View style={styles.heroRow}>
          <View style={styles.heroDetails}>
            <Text accessibilityRole="header" style={styles.heroHeading}>
              {first.title}
            </Text>
            <View style={styles.timeRow}>
              <TodaySymbol name="clock" muted />
              <Text style={styles.heroTime}>
                Today · {groupTimeLabel(group)}
              </Text>
            </View>
            {first.promise ? (
              <Text style={styles.promiseLabel}>Promised</Text>
            ) : null}
          </View>
          <Image
            source={art}
            contentFit="cover"
            contentPosition="bottom"
            accessible={false}
            importantForAccessibility="no"
            style={styles.heroArt}
          />
        </View>
        {group.items.length > 1 ? (
          <View>
            {group.items.slice(1, 2).map((item) => (
              <HeroPlan key={item.ref} item={item} openPlan={openPlan} />
            ))}
          </View>
        ) : null}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Open plan"
          accessibilityHint={first.title}
          onPress={() => openPlan(first.ref)}
          style={({ pressed }) => [styles.openPlan, pressed && styles.pressed]}
        >
          <Text style={styles.heroActionText}>Open plan</Text>
          <Text accessible={false} style={styles.heroArrow}>
            ›
          </Text>
        </Pressable>
        {group.items.length > 2 ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => openPlans(day)}
            style={({ pressed }) => [
              styles.heroAction,
              pressed && styles.pressed,
            ]}
          >
            <Text style={styles.viewAllText}>
              {"View all " + planCount(group.items.length)} ›
            </Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

export function TodayPlanSummary({
  projection,
  day,
  now,
  openPlan,
  openPlans,
}: PlanActions & { projection: TodayPlanProjection; day: string; now: Date }) {
  const later = projection.laterPreview;
  const firstLater = later?.items[0];
  return (
    <View style={styles.summary}>
      {later && firstLater ? (
        <View style={styles.summaryHeader}>
          <Text accessibilityRole="header" style={styles.sectionTitle}>
            {later.instant === null || later.instant <= now.getTime()
              ? "Also today"
              : "Later today"}
          </Text>
          <Text style={styles.meta}>
            {planCount(projection.dayTotal)} today
          </Text>
        </View>
      ) : null}
      {later && firstLater ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={firstLater.title + ", " + groupTimeLabel(later)}
          accessibilityHint="Open plan details"
          onPress={() => openPlan(firstLater.ref)}
          style={({ pressed }) => [styles.preview, pressed && styles.pressed]}
        >
          <View
            style={[styles.marker, firstLater.promise && styles.promiseMarker]}
          >
            <Text
              accessible={false}
              style={[styles.symbol, firstLater.promise && styles.promise]}
            >
              {firstLater.promise
                ? "♡"
                : firstLater.weekdays.length
                  ? "↻"
                  : "◷"}
            </Text>
          </View>
          <View style={styles.previewText}>
            <Text style={styles.planTitle}>{firstLater.title}</Text>
            <Text style={styles.meta}>{groupTimeLabel(later)}</Text>
          </View>
          <Text accessible={false} style={styles.chevron}>
            ›
          </Text>
        </Pressable>
      ) : null}
      {projection.dayTotal > 0 &&
      !(projection.dayTotal === 1 && projection.hero?.items.length === 1) &&
      !(
        projection.hero &&
        projection.hero.items.length > 2 &&
        projection.hero.items.length === projection.dayTotal
      ) ? (
        <Pressable
          accessibilityRole="button"
          onPress={() => openPlans(day)}
          style={({ pressed }) => [styles.link, pressed && styles.pressed]}
        >
          <Text style={styles.linkText}>
            View day · {planCount(projection.dayTotal)} ›
          </Text>
        </Pressable>
      ) : null}
      {projection.earlierPromises.length ? (
        <Pressable
          accessibilityRole="button"
          accessibilityHint="Review earlier open promises"
          onPress={() => openPlans(day, "open")}
          style={({ pressed }) => [styles.link, pressed && styles.pressed]}
        >
          <Text style={styles.linkText}>
            Still open · {projection.earlierPromises.length} ›
          </Text>
        </Pressable>
      ) : null}
      {projection.catchUpPending ? (
        <View>
          <Text accessibilityLiveRegion="polite" style={styles.meta}>
            Earlier promises are still loading.
          </Text>
          <Pressable
            accessibilityRole="button"
            onPress={() => openPlans(day, "open")}
            style={({ pressed }) => [styles.link, pressed && styles.pressed]}
          >
            <Text style={styles.linkText}>Open Plans ›</Text>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  hero: {
    backgroundColor: colors.mint,
    borderRadius: 24,
    overflow: "hidden",
  },
  heroContent: { padding: spacing.base, gap: spacing.md },
  heroRow: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  heroDetails: { flex: 1, gap: spacing.xs },
  heroArt: { width: 64, height: 64, borderRadius: radius.control },
  timeRow: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: spacing.xs,
  },
  heroTime: {
    color: colors.muted,
    fontFamily: fonts.strong,
    fontSize: 16,
    flexShrink: 1,
  },
  promiseLabel: { color: colors.clay, fontFamily: fonts.strong, fontSize: 14 },
  eyebrow: {
    color: colors.action,
    fontFamily: fonts.strong,
    fontSize: 14,
  },
  heroHeading: {
    color: colors.text,
    fontFamily: fonts.heading,
    fontSize: 24,
    flexShrink: 1,
  },
  heroPlan: {
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    paddingVertical: spacing.xs,
  },
  symbol: { color: colors.action, fontSize: 24 },
  promise: { color: colors.clay },
  planTitle: {
    color: colors.text,
    fontFamily: fonts.strong,
    fontSize: 16,
    flexShrink: 1,
  },
  heroAction: {
    minHeight: 48,
    alignSelf: "flex-start",
    justifyContent: "center",
    paddingHorizontal: spacing.base,
    paddingVertical: spacing.sm,
    borderRadius: radius.card,
    backgroundColor: "transparent",
  },
  viewAllText: { color: colors.action, fontFamily: fonts.strong, fontSize: 16 },
  openPlan: {
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.xs,
    paddingHorizontal: spacing.base,
    paddingVertical: spacing.sm,
    borderRadius: radius.control,
    backgroundColor: colors.action,
  },
  heroArrow: { color: colors.onAction, fontSize: 24 },
  heroActionText: {
    color: colors.onAction,
    fontFamily: fonts.strong,
    fontSize: 16,
  },
  summary: { gap: spacing.md },
  summaryHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    flexWrap: "wrap",
    gap: spacing.sm,
  },
  sectionTitle: { color: colors.text, fontFamily: fonts.strong, fontSize: 20 },
  preview: {
    minHeight: 64,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    padding: spacing.md,
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.card,
  },
  marker: {
    width: 44,
    height: 44,
    borderRadius: radius.control,
    backgroundColor: colors.mint,
    justifyContent: "center",
    alignItems: "center",
  },
  promiseMarker: { backgroundColor: colors.peach },
  previewText: { flex: 1, gap: spacing.xs },
  meta: { color: colors.muted, fontFamily: fonts.body, fontSize: 14 },
  chevron: { color: colors.muted, fontSize: 24 },
  link: {
    minHeight: 48,
    justifyContent: "center",
    alignSelf: "flex-start",
    paddingVertical: spacing.sm,
  },
  linkText: { color: colors.action, fontFamily: fonts.strong, fontSize: 16 },
  pressed: { opacity: 0.75 },
});
