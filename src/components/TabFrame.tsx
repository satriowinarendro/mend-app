import React, { type ReactNode } from "react";
import { useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { StyleSheet, View, Text } from "react-native";
import { colors, fonts, spacing } from "../theme";
import { TextAction } from "./ui";

export function TabFrame({ children }: { children: ReactNode }) {
  const router = useRouter();
  return (
    <SafeAreaView edges={["top"]} style={styles.root}>
      <View style={styles.header}>
        <Text style={styles.brand} accessibilityLabel="Mend">
          Mend
        </Text>
        <View style={styles.actions}>
          <TextAction label="Add" onPress={() => router.push("/add")} />
          <TextAction label="Help" onPress={() => router.push("/help")} />
        </View>
      </View>
      <View style={styles.content}>{children}</View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.canvas },
  header: {
    minHeight: 56,
    paddingHorizontal: spacing.lg,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  brand: { fontFamily: fonts.heading, fontSize: 22, color: colors.text },
  actions: { flexDirection: "row", alignItems: "center", gap: spacing.xs },
  content: { flex: 1 },
});
