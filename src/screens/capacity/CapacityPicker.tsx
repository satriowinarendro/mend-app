import React, { useState } from "react";
import { Image } from "expo-image";
import {
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import type { CapacityLevel } from "../../features/journal/types";
import { colors, fonts, spacing } from "../../theme";

export const CAPACITY_LEVELS: readonly CapacityLevel[] = [
  "plenty",
  "enough",
  "low",
  "drained",
];

const labelSize = { standard: 14, compact: 13 } as const;
const compactTileGap = 5;
// Allow 3.85 em for the widest bundled DM Sans semibold capacity label.
const labelWidthEm = 3.85;

const levels = {
  plenty: {
    label: "Plenty",
    tile: "#E1F2E8",
    edge: "#CCE8DA",
    ink: "#174F41",
    image: require("./assets/water-plenty.svg"),
  },
  enough: {
    label: "Enough",
    tile: "#E1F2F0",
    edge: "#CCE6E3",
    ink: "#1B5154",
    image: require("./assets/water-enough.svg"),
  },
  low: {
    label: "Low",
    tile: "#E6EFF7",
    edge: "#D0E2EE",
    ink: "#294E69",
    image: require("./assets/water-low.svg"),
  },
  drained: {
    label: "Drained",
    tile: "#EEECF7",
    edge: "#DCD9ED",
    ink: "#4C476D",
    image: require("./assets/water-drained.svg"),
  },
} as const;

const icons = {
  check: require("./assets/check.svg"),
  pen: require("./assets/pen.svg"),
  pause: require("./assets/pause.svg"),
};

export function capacityLabel(level: CapacityLevel): string {
  return levels[level].label;
}

function hasVisibleWebFocus(target: unknown): boolean {
  const element = target as { matches?: (selector: string) => boolean } | null;
  return !!element?.matches?.(":focus-visible");
}

function DecorativeImage({ source, size }: { source: number; size: number }) {
  return (
    <View
      accessible={false}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      pointerEvents="none"
    >
      <Image
        source={source}
        style={{ width: size, height: size }}
        contentFit="contain"
      />
    </View>
  );
}

function CapacityTile({
  level,
  mode,
  compact,
  twoColumns,
  selected,
  onSelect,
}: {
  level: CapacityLevel;
  mode: CapacityPickerProps["mode"];
  compact: boolean;
  twoColumns: boolean;
  selected: boolean;
  onSelect: (level: CapacityLevel) => void;
}) {
  const [focused, setFocused] = useState(false);
  const choice = levels[level];
  const size = mode === "sheet" ? 42 : mode === "plans" ? 34 : 39;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={choice.label}
      accessibilityState={
        mode === "sheet" && selected ? { selected: true } : undefined
      }
      onFocus={(event) => {
        // Pointer focus on the browser should not look like a saved choice.
        setFocused(
          Platform.OS !== "web" || hasVisibleWebFocus(event.nativeEvent.target),
        );
      }}
      onBlur={() => setFocused(false)}
      onPointerDown={
        Platform.OS === "web" ? () => setFocused(false) : undefined
      }
      onPress={() => onSelect(level)}
      style={({ pressed }) => [
        styles.tile,
        compact && styles.compactTile,
        twoColumns && styles.twoColumnTile,
        mode === "plans"
          ? styles.plansTile
          : mode === "sheet"
            ? styles.sheetTile
            : null,
        { backgroundColor: choice.tile },
        pressed && styles.pressed,
      ]}
    >
      <View
        pointerEvents="none"
        accessible={false}
        style={[
          styles.tileEdge,
          compact && styles.compactEdge,
          { borderColor: choice.edge },
        ]}
      />
      <DecorativeImage source={choice.image} size={size} />
      <Text
        style={[
          styles.tileText,
          compact && styles.compactText,
          { color: choice.ink },
        ]}
      >
        {choice.label}
      </Text>
      {(selected || focused) && (
        <View
          pointerEvents="none"
          accessible={false}
          style={[styles.insetOutline, focused && styles.focusOutline]}
        />
      )}
      {selected && (
        <View
          pointerEvents="none"
          accessible={false}
          style={[styles.checkBadge, { borderColor: choice.tile }]}
        >
          <Image
            source={icons.check}
            style={styles.badgeImage}
            contentFit="contain"
            tintColor={colors.onAction}
          />
        </View>
      )}
    </Pressable>
  );
}

export interface CapacityPickerProps {
  mode: "today" | "plans" | "sheet";
  onSelect: (level: CapacityLevel) => void;
  selectedLevel?: CapacityLevel;
  latest?: { timeLabel: string; level: CapacityLevel };
  onAddThought?: () => void;
  onPause?: () => void;
  onInspectLatest?: () => void;
}

export function CapacityPicker({
  mode,
  onSelect,
  selectedLevel,
  latest,
  onAddThought,
  onPause,
  onInspectLatest,
}: CapacityPickerProps) {
  const { width, fontScale } = useWindowDimensions();
  const [layout, setLayout] = useState<{
    width: number;
    windowWidth: number;
  } | null>(null);
  // Start with the standard screen gutter while waiting for the parent layout.
  const contentWidth =
    layout?.windowWidth === width
      ? layout.width
      : width - 2 * (width <= 359 ? spacing.base : spacing.lg);
  const compact = width <= 359 || contentWidth <= 330;
  const gap = compact ? compactTileGap : spacing.sm;
  const widestLabel =
    (compact ? labelSize.compact : labelSize.standard) *
    fontScale *
    labelWidthEm;
  const fourColumnWidth = (contentWidth - gap * 3) / 4;
  const useTwoColumns = fourColumnWidth < widestLabel + (compact ? 0 : 4);
  return (
    <View
      style={[
        styles.picker,
        width <= 359 && mode !== "sheet" && styles.compactSection,
      ]}
      onLayout={(event) => {
        const measured = event.nativeEvent.layout.width;
        setLayout((current) =>
          current?.width === measured && current.windowWidth === width
            ? current
            : { width: measured, windowWidth: width },
        );
      }}
    >
      {mode !== "sheet" && (
        <View style={styles.header}>
          <Text accessibilityRole="header" style={styles.heading}>
            My capacity
          </Text>
          {onPause && (
            <Pressable
              accessibilityRole="button"
              onPress={onPause}
              style={({ pressed }) => [
                styles.action,
                pressed && styles.pressed,
              ]}
            >
              <DecorativeImage source={icons.pause} size={20} />
              <Text style={styles.actionText}>Pause reminders</Text>
            </Pressable>
          )}
        </View>
      )}
      <View
        style={[
          styles.tiles,
          compact && styles.compactTiles,
          useTwoColumns && styles.twoColumnTiles,
        ]}
      >
        {CAPACITY_LEVELS.map((level) => (
          <CapacityTile
            key={level}
            level={level}
            mode={mode}
            compact={compact}
            twoColumns={useTwoColumns}
            selected={mode === "sheet" && selectedLevel === level}
            onSelect={onSelect}
          />
        ))}
      </View>
      {mode !== "sheet" &&
        (latest ? (
          <View style={styles.footer}>
            <View style={styles.saved}>
              <DecorativeImage source={icons.check} size={20} />
              {onInspectLatest ? (
                <Pressable
                  accessibilityRole="button"
                  onPress={onInspectLatest}
                  style={({ pressed }) => [
                    styles.action,
                    pressed && styles.pressed,
                  ]}
                >
                  <Text style={styles.savedText}>
                    {latest.timeLabel} · {capacityLabel(latest.level)}
                  </Text>
                </Pressable>
              ) : (
                <Text style={styles.savedText}>
                  {latest.timeLabel} · {capacityLabel(latest.level)}
                </Text>
              )}
            </View>
            <View style={styles.footerActions}>
              {onAddThought && (
                <Pressable
                  accessibilityRole="button"
                  onPress={onAddThought}
                  style={({ pressed }) => [
                    styles.action,
                    pressed && styles.pressed,
                  ]}
                >
                  <DecorativeImage source={icons.pen} size={20} />
                  <Text style={styles.actionText}>Add a thought</Text>
                </Pressable>
              )}
            </View>
          </View>
        ) : (
          <Text style={styles.help}>
            Tap a level to save it in today’s journal.
          </Text>
        ))}
    </View>
  );
}

const styles = StyleSheet.create({
  picker: { gap: spacing.sm },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    flexWrap: "wrap",
    gap: spacing.sm,
  },
  heading: { color: colors.text, fontFamily: fonts.strong, fontSize: 20 },
  tiles: { flexDirection: "row", gap: spacing.sm, alignItems: "stretch" },
  compactTiles: { gap: compactTileGap },
  twoColumnTiles: { flexWrap: "wrap" },
  tile: {
    flex: 1,
    minWidth: 0,
    minHeight: 84,
    paddingHorizontal: 2,
    paddingVertical: 10,
    gap: 6,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 18,
    borderCurve: "continuous",
  },
  tileEdge: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    borderWidth: 1,
    borderRadius: 18,
    borderCurve: "continuous",
  },
  compactEdge: { borderRadius: 15 },
  compactSection: { marginHorizontal: -spacing.sm },
  plansTile: { minHeight: 72, paddingVertical: 8, gap: 4 },
  compactTile: { paddingHorizontal: 0, borderRadius: 15 },
  twoColumnTile: { flex: 0, flexBasis: "45%", flexGrow: 1, flexShrink: 0 },
  sheetTile: { minHeight: 96, gap: 9 },
  tileText: {
    fontFamily: fonts.strong,
    fontSize: labelSize.standard,
    textAlign: "center",
    flexShrink: 1,
    maxWidth: "100%",
  },
  compactText: { fontSize: labelSize.compact },
  insetOutline: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    borderWidth: 2,
    borderColor: colors.action,
    borderRadius: 17,
    borderCurve: "continuous",
  },
  focusOutline: { borderWidth: 3 },
  checkBadge: {
    position: "absolute",
    top: 3,
    right: 3,
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.action,
  },
  badgeImage: { width: 12, height: 12 },
  pressed: { opacity: 0.75 },
  action: {
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.xs,
  },
  actionText: { color: colors.action, fontFamily: fonts.strong, fontSize: 14 },
  help: { color: colors.muted, fontFamily: fonts.body, fontSize: 14 },
  footer: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    flexWrap: "wrap",
    gap: spacing.sm,
  },
  saved: { flexDirection: "row", alignItems: "center", gap: spacing.xs },
  savedText: { color: colors.muted, fontFamily: fonts.body, fontSize: 14 },
  footerActions: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: spacing.md,
  },
});
