import React, { type ReactNode } from "react";
import { useRouter } from "expo-router";
import { SymbolView, type SymbolViewProps } from "expo-symbols";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { colors, fonts, radius, spacing } from "../theme";
import { SafeAreaFrame } from "./layout";

export type MendTabName = "today" | "plans" | "notes";
export type MendTabItem = {
  name: MendTabName;
  selected: boolean;
  onPress: () => void;
};

const tabLabels: Record<MendTabName, string> = {
  today: "Today",
  plans: "Plans",
  notes: "Notes",
};
const tabIcons: Record<MendTabName, SymbolViewProps["name"]> = {
  today: { ios: "house", android: "home", web: "home" },
  plans: { ios: "clock", android: "schedule", web: "schedule" },
  notes: { ios: "note.text", android: "description", web: "description" },
};

// The shared header stays with each tab so its screen content retains its position.
export function TabFrame({ children }: { children: ReactNode }) {
  const router = useRouter();
  return (
    <SafeAreaFrame
      edges={["top", "left", "right"]}
      handledByParent={["bottom"]}
      style={styles.root}
    >
      <View style={styles.header}>
        <View style={styles.brandGroup}>
          <SymbolView
            name={{ ios: "leaf.fill", android: "spa", web: "spa" }}
            size={26}
            tintColor={colors.action}
            accessible={false}
            importantForAccessibility="no"
          />
          <Text style={styles.brand} accessibilityLabel="Mend">
            Mend
          </Text>
        </View>
        <View style={styles.headerActions}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Help"
            onPress={() => router.push("/help")}
            style={({ pressed }) => [styles.help, pressed && styles.pressed]}
          >
            <SymbolView
              name={{
                ios: "checkmark.shield",
                android: "verified_user",
                web: "verified_user",
              }}
              size={22}
              tintColor={colors.action}
              accessible={false}
              importantForAccessibility="no"
            />
            <Text style={styles.helpText}>Help</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Settings"
            onPress={() => router.push("/settings")}
            style={({ pressed }) => [styles.help, pressed && styles.pressed]}
          >
            <SymbolView
              name={{
                ios: "slider.horizontal.3",
                android: "tune",
                web: "tune",
              }}
              size={22}
              tintColor={colors.action}
              accessible={false}
              importantForAccessibility="no"
            />
            <Text style={styles.helpText}>Settings</Text>
          </Pressable>
        </View>
      </View>
      <View style={styles.content}>{children}</View>
    </SafeAreaFrame>
  );
}

// A separate Add action opens the capture menu without becoming a fourth tab.
export function MendTabBarView({
  items,
  onAdd,
}: {
  items: MendTabItem[];
  onAdd: () => void;
}) {
  return (
    <SafeAreaFrame edges={["bottom", "left", "right"]} style={styles.barSafe}>
      <View style={styles.bar}>
        <View role="tablist" style={styles.tabGroup}>
          {(["today", "plans", "notes"] as const).map((tabName) => {
            const item = items.find((entry) => entry.name === tabName);
            if (!item) return null;
            const { name, selected, onPress } = item;
            return (
              <Pressable
                key={name}
                accessibilityRole="tab"
                accessibilityLabel={tabLabels[name]}
                accessibilityState={{ selected }}
                onPress={onPress}
                style={({ pressed }) => [styles.tab, pressed && styles.pressed]}
              >
                <View style={[styles.tabIcon, selected && styles.selectedIcon]}>
                  <SymbolView
                    name={tabIcons[name]}
                    size={25}
                    tintColor={selected ? colors.action : colors.muted}
                    accessible={false}
                    importantForAccessibility="no"
                  />
                </View>
                <Text style={[styles.tabText, selected && styles.selectedText]}>
                  {tabLabels[name]}
                </Text>
              </Pressable>
            );
          })}
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Add"
          accessibilityHint="Plan something or save a note"
          onPress={onAdd}
          style={({ pressed }) => [styles.add, pressed && styles.pressed]}
        >
          <SymbolView
            name={{ ios: "plus", android: "add", web: "add" }}
            size={22}
            tintColor={colors.onAction}
            accessible={false}
            importantForAccessibility="no"
          />
          <Text style={styles.addText}>Add</Text>
        </Pressable>
      </View>
    </SafeAreaFrame>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.canvas },
  header: {
    minHeight: 56,
    paddingHorizontal: spacing.lg,
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
  },
  brandGroup: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  headerActions: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    flexShrink: 1,
    maxWidth: "100%",
    marginLeft: "auto",
  },
  brand: { fontFamily: fonts.heading, fontSize: 22, color: colors.action },
  help: {
    minHeight: 48,
    minWidth: 48,
    paddingHorizontal: spacing.sm,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  helpText: { fontFamily: fonts.strong, fontSize: 16, color: colors.action },
  content: { flex: 1 },
  barSafe: {
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  bar: {
    minHeight: 72,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.sm,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
  },
  tabGroup: { flex: 1, flexDirection: "row", alignItems: "center" },
  tab: {
    flex: 1,
    minWidth: 48,
    minHeight: 48,
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.xs,
  },
  tabIcon: {
    minWidth: 48,
    minHeight: 32,
    paddingHorizontal: spacing.md,
    borderRadius: radius.card,
    alignItems: "center",
    justifyContent: "center",
  },
  selectedIcon: { backgroundColor: colors.mint },
  tabText: {
    fontFamily: fonts.strong,
    fontSize: 12,
    color: colors.muted,
    textAlign: "center",
  },
  selectedText: { color: colors.action },
  add: {
    minHeight: 48,
    minWidth: 64,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.card,
    backgroundColor: colors.action,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.xs,
    marginHorizontal: spacing.xs,
  },
  addText: { fontFamily: fonts.strong, fontSize: 16, color: colors.onAction },
  pressed: { opacity: 0.75 },
});
