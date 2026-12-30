import React from "react";
import { Image } from "expo-image";
import {
  ScrollView,
  StyleSheet,
  View,
  useWindowDimensions,
} from "react-native";
import { SafeAreaFrame } from "../../components/layout";
import { ActionButton, Body, Heading } from "../../components/ui";
import { colors, spacing } from "../../theme";

const stillWater = require("../../../assets/images/still-water-source.png");

export function LockScreen({
  error,
  disabled,
  onUnlock,
}: {
  error: string;
  disabled: boolean;
  onUnlock: () => void;
}) {
  const { fontScale } = useWindowDimensions();
  return (
    <SafeAreaFrame
      edges={["top", "left", "right", "bottom"]}
      style={styles.screen}
    >
      <ScrollView
        contentInsetAdjustmentBehavior="never"
        contentContainerStyle={styles.content}
      >
        <View
          style={styles.art}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          pointerEvents="none"
        >
          <Image
            source={stillWater}
            contentFit="fill"
            style={styles.artImage}
          />
        </View>
        <View style={styles.message}>
          <Heading style={styles.title}>Mend is locked</Heading>
          <Body style={styles.description}>
            Use your device authentication to open Mend.
          </Body>
          {error ? (
            <Body accessibilityLiveRegion="polite" style={styles.description}>
              {error}
            </Body>
          ) : null}
        </View>
        <ActionButton
          label="Unlock Mend"
          disabled={disabled}
          onPress={onUnlock}
          style={{ minHeight: Math.max(48, Math.ceil(40 * fontScale)) }}
        />
      </ScrollView>
    </SafeAreaFrame>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.canvas },
  content: {
    flexGrow: 1,
    justifyContent: "center",
    gap: spacing.lg,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.xl + spacing.base,
    paddingBottom: spacing.xl,
  },
  art: {
    alignSelf: "center",
    width: "90%",
    maxWidth: 304,
    aspectRatio: 640 / 400,
    overflow: "hidden",
  },
  // Show the approved 640 by 400 region of the unchanged 2172 by 724 source.
  artImage: {
    position: "absolute",
    width: "339.375%",
    height: "181%",
    left: "-221.875%",
    top: "-52.5%",
  },
  message: { alignItems: "center", gap: spacing.md },
  title: { fontSize: 32, lineHeight: 40, textAlign: "center" },
  description: { color: colors.muted, textAlign: "center", maxWidth: 310 },
});
