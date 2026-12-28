import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import type { CapacityEvent } from "../../features/journal/types";
import { colors, fonts, spacing } from "../../theme";
import { CAPACITY_LEVELS, capacityLabel } from "./CapacityPicker";

export interface CapacityChartProps {
  events: readonly CapacityEvent[];
  onEdit: (event: CapacityEvent) => void;
  onViewList: () => void;
  onLogNow?: () => void;
  formatTime: (
    recordedAt: number,
    zone?: string,
    offsetMinutes?: number,
  ) => string;
}

function splitTime(time: string): [string, string | undefined] {
  const parts = /^(.*)\s+([ap]\.?(?:m)\.?)$/i.exec(time);
  return parts ? [parts[1], parts[2]] : [time, undefined];
}

function ChartAction({
  label,
  visibleLabel = label,
  onPress,
}: {
  label: string;
  visibleLabel?: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [styles.action, pressed && styles.pressed]}
    >
      <Text style={styles.actionText}>{visibleLabel}</Text>
    </Pressable>
  );
}

/** Columns show sequence. The time labels retain the actual recorded times. */
export function CapacityChart({
  events,
  onEdit,
  onViewList,
  onLogNow,
  formatTime,
}: CapacityChartProps) {
  const { fontScale } = useWindowDimensions();
  const [viewportWidth, setViewportWidth] = useState(0);
  const scroll = useRef<FlatList<CapacityEvent>>(null);
  const ordered = useMemo(
    () =>
      [...events].sort(
        (a, b) => a.recordedAt - b.recordedAt || a.id.localeCompare(b.id),
      ),
    [events],
  );
  const count = ordered.length;
  const pitch = Math.ceil((count === 1 ? 22 : 28) * Math.max(1, fontScale));
  const plotHeight = 4 * pitch;
  const minColumn = Math.max(56, Math.ceil(56 * fontScale));
  const columnWidth = count ? Math.max(viewportWidth / count, minColumn) : 0;
  const plotWidth = columnWidth * count;
  const scrollable = plotWidth > viewportWidth + 1 && viewportWidth > 0;

  // Scroll on opening, appending or resizing. Editing a moment leaves the
  // current horizontal position alone.
  const previousLayout = useRef<{
    count: number;
    width: number;
    plotWidth: number;
  } | null>(null);
  useEffect(() => {
    const previous = previousLayout.current;
    previousLayout.current = { count, width: viewportWidth, plotWidth };
    if (
      !scrollable ||
      (previous &&
        count <= previous.count &&
        viewportWidth === previous.width &&
        plotWidth === previous.plotWidth)
    )
      return;
    const frame = requestAnimationFrame(() => {
      scroll.current?.scrollToOffset({
        offset: Math.max(0, plotWidth - viewportWidth),
        animated: false,
      });
    });
    return () => cancelAnimationFrame(frame);
  }, [count, plotWidth, scrollable, viewportWidth]);

  if (!count && !onLogNow) return null;

  return (
    <View style={count ? styles.card : undefined}>
      <View style={styles.header}>
        <Text accessibilityRole="header" style={styles.heading}>
          My capacity
        </Text>
        <View style={styles.actions}>
          {count > 0 && <ChartAction label="View list" onPress={onViewList} />}
          {onLogNow && (
            <ChartAction
              label="Log now"
              visibleLabel="+ Log now"
              onPress={onLogNow}
            />
          )}
        </View>
      </View>
      {count > 0 && (
        <View style={styles.chart}>
          <View
            importantForAccessibility="no-hide-descendants"
            accessibilityElementsHidden
            style={styles.axis}
          >
            {CAPACITY_LEVELS.map((level) => (
              <View key={level} style={[styles.axisRow, { height: pitch }]}>
                <Text style={styles.axisText}>{capacityLabel(level)}</Text>
              </View>
            ))}
          </View>
          <View
            testID="capacity-chart-viewport"
            style={styles.viewport}
            onLayout={(event) =>
              setViewportWidth(event.nativeEvent.layout.width)
            }
          >
            <View
              pointerEvents="none"
              accessible={false}
              importantForAccessibility="no-hide-descendants"
              style={[styles.grid, { height: plotHeight }]}
            >
              {CAPACITY_LEVELS.map((level, index) => (
                <View
                  key={level}
                  style={[styles.gridLine, { top: (index + 0.5) * pitch }]}
                />
              ))}
            </View>
            <FlatList
              ref={scroll}
              horizontal
              data={ordered}
              keyExtractor={(event) => event.id}
              getItemLayout={(_, index) => ({
                length: columnWidth,
                offset: columnWidth * index,
                index,
              })}
              showsHorizontalScrollIndicator={scrollable}
              renderItem={({ item: event, index }) => {
                const time = formatTime(
                  event.recordedAt,
                  event.zone,
                  event.offsetMinutes,
                );
                const label = capacityLabel(event.level);
                const [clock, period] = splitTime(time);
                const row = CAPACITY_LEVELS.indexOf(event.level);
                return (
                  <Pressable
                    key={event.id}
                    accessibilityRole="button"
                    accessibilityLabel={`${time} · ${label}, entry ${index + 1} of ${count}`}
                    onPress={() => onEdit(event)}
                    style={({ pressed }) => [
                      styles.column,
                      { width: columnWidth },
                      pressed && styles.pressed,
                    ]}
                  >
                    <View
                      accessible={false}
                      importantForAccessibility="no-hide-descendants"
                      accessibilityElementsHidden
                      pointerEvents="none"
                      style={[styles.track, { height: plotHeight }]}
                    >
                      <View
                        style={[
                          styles.guide,
                          { top: pitch * 0.25, bottom: pitch * 0.25 },
                        ]}
                      />
                      <View
                        style={[styles.halo, { top: (row + 0.5) * pitch - 11 }]}
                      >
                        <View style={styles.dot} />
                      </View>
                    </View>
                    <View style={styles.caption}>
                      {count === 1 ? (
                        <Text style={styles.singleCaption}>
                          {time} · {label}
                        </Text>
                      ) : count >= 4 || columnWidth < 90 * fontScale ? (
                        <>
                          <Text style={styles.timeText}>{clock}</Text>
                          {period && (
                            <Text style={styles.timeText}>{period}</Text>
                          )}
                        </>
                      ) : (
                        <Text style={styles.timeText}>{time}</Text>
                      )}
                    </View>
                  </Pressable>
                );
              }}
            />
          </View>
        </View>
      )}
      {scrollable && (
        <Text style={styles.hint}>
          {count} entries · Scroll sideways or view list
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.canvas,
    borderWidth: 1,
    borderColor: "#CFDDD4",
    borderRadius: 20,
    borderCurve: "continuous",
    padding: spacing.base,
    gap: spacing.sm,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    flexWrap: "wrap",
    gap: spacing.xs,
  },
  heading: { color: colors.text, fontFamily: fonts.strong, fontSize: 20 },
  actions: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: spacing.sm,
  },
  action: {
    minWidth: 48,
    minHeight: 48,
    justifyContent: "center",
    alignItems: "center",
  },
  actionText: { color: colors.action, fontFamily: fonts.strong, fontSize: 14 },
  chart: { flexDirection: "row", alignItems: "flex-start", gap: spacing.xs },
  axis: { justifyContent: "flex-start" },
  axisRow: { justifyContent: "center" },
  axisText: { color: colors.muted, fontFamily: fonts.body, fontSize: 14 },
  viewport: { flex: 1, minWidth: 0 },
  grid: { position: "absolute", top: 0, left: 0, right: 0 },
  gridLine: {
    position: "absolute",
    left: 0,
    right: 0,
    borderTopWidth: 1,
    borderColor: "#D5E1DA",
  },
  column: { minWidth: 0, alignItems: "center" },
  track: { width: "100%", position: "relative" },
  guide: {
    position: "absolute",
    left: "50%",
    borderLeftWidth: 1,
    borderStyle: "dashed",
    borderColor: "#C3D4CA",
  },
  halo: {
    position: "absolute",
    left: "50%",
    marginLeft: -11,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: "#D9EEE5",
    alignItems: "center",
    justifyContent: "center",
  },
  dot: {
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: colors.action,
  },
  caption: {
    minHeight: 48,
    alignItems: "center",
    justifyContent: "flex-start",
    paddingHorizontal: 2,
    paddingTop: spacing.sm,
    paddingBottom: spacing.xs,
  },
  timeText: {
    color: colors.text,
    fontFamily: fonts.strong,
    fontSize: 14,
    textAlign: "center",
    fontVariant: ["tabular-nums"],
  },
  singleCaption: {
    color: colors.action,
    fontFamily: fonts.strong,
    fontSize: 14,
    textAlign: "center",
  },
  hint: { color: colors.muted, fontFamily: fonts.body, fontSize: 14 },
  pressed: { opacity: 0.72 },
});
