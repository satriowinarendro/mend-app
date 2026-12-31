import React from "react";
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import { SafeAreaFrame } from "../components/layout";
import { DISCOVERY_KEYS, type DiscoveryKey } from "../features/practices/types";
import {
  suggestPractices,
  type SituationKey,
} from "../features/practices/catalog";
import { colors, fonts, spacing } from "../theme";
import {
  ErrorText,
  groupLabels,
  safetyFor,
  useNow,
  useWrite,
  type M1ScreenProps,
} from "./M1Shared";

export const situationLabels: Record<SituationKey, string> = {
  invitation: "I say yes before checking how a plan affects us.",
  workFatigue: "I go quiet when work gets tiring.",
  listenFirst: "I start solving things before I listen.",
  forgottenPromises: "I forget things I promised to do.",
  unevenPlanning: "One of us carries most of the planning.",
};

type Step = "preferences" | "situations" | "suggestions";

function Choice({
  label,
  selected,
  onPress,
  compact,
  disabled,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
  compact?: boolean;
  disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected, disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      android_ripple={{ color: colors.border }}
      style={({ pressed }) => [
        styles.choice,
        !compact && styles.gridChoice,
        compact && styles.situation,
        selected && styles.selected,
        pressed && styles.pressed,
        disabled && styles.disabled,
      ]}
    >
      <Text style={[styles.choiceText, selected && styles.selectedText]}>
        {label}
      </Text>
    </Pressable>
  );
}

export function TopicGrid({
  selected,
  onToggle,
  disabled,
}: {
  selected: DiscoveryKey[];
  onToggle: (key: DiscoveryKey) => void;
  disabled?: boolean;
}) {
  const { width, fontScale } = useWindowDimensions();
  const singleColumn = width / fontScale < 340;
  return (
    <View style={[styles.grid, singleColumn && styles.singleGrid]}>
      {DISCOVERY_KEYS.map((key) => (
        <View
          key={key}
          style={singleColumn ? styles.fullCell : styles.gridCell}
        >
          <Choice
            label={groupLabels[key]}
            selected={selected.includes(key)}
            onPress={() => onToggle(key)}
            disabled={disabled}
          />
        </View>
      ))}
    </View>
  );
}

function TextLink({
  label,
  onPress,
  arrow,
  back,
  disabled,
}: {
  label: string;
  onPress: () => void;
  arrow?: boolean;
  back?: boolean;
  disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.link,
        arrow && styles.rowLink,
        pressed && styles.pressed,
        disabled && styles.disabled,
      ]}
    >
      {back && (
        <Text
          accessible={false}
          importantForAccessibility="no"
          style={styles.arrow}
        >
          ‹
        </Text>
      )}
      <Text style={styles.linkText}>{label}</Text>
      {arrow && (
        <Text
          accessible={false}
          importantForAccessibility="no"
          style={styles.arrow}
        >
          ›
        </Text>
      )}
    </Pressable>
  );
}

function Primary({
  label,
  onPress,
  disabled,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.primary,
        pressed && styles.pressed,
        disabled && styles.disabled,
      ]}
    >
      <Text style={styles.primaryText}>{label}</Text>
    </Pressable>
  );
}

export function SetupDiscoveryScreen({
  step,
  state,
  dispatch,
  navigate,
  back,
  setupDiscovery = [],
  setSetupDiscovery,
  setupSituations = [],
  setSetupSituations,
}: M1ScreenProps & { step: Step }) {
  const now = useNow();
  const safety = safetyFor(state, now);
  const { busy, error, write } = useWrite(dispatch);
  const suggestions = suggestPractices(setupDiscovery, setupSituations, safety);

  function togglePreference(key: DiscoveryKey) {
    setSetupDiscovery?.(
      setupDiscovery.includes(key)
        ? setupDiscovery.filter((item) => item !== key)
        : [...setupDiscovery, key],
    );
  }

  function toggleSituation(key: SituationKey) {
    setSetupSituations?.(
      setupSituations.includes(key)
        ? setupSituations.filter((item) => item !== key)
        : [...setupSituations, key],
    );
  }

  async function skip() {
    if (await write({ type: "completeSetup" })) {
      setSetupDiscovery?.([]);
      setSetupSituations?.([]);
      navigate("today");
    }
  }

  function viewPractice(id: string) {
    navigate("detail", { id });
  }

  return (
    <SafeAreaFrame
      edges={["top", "bottom", "left", "right"]}
      style={styles.root}
    >
      <View style={styles.nav}>
        {step !== "preferences" && (
          <TextLink label="Back" back onPress={back} disabled={busy} />
        )}
        <View style={styles.navEnd}>
          <TextLink
            label="Skip to Today"
            onPress={() => void skip()}
            disabled={busy}
          />
        </View>
      </View>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      >
        <Text accessibilityRole="header" style={styles.title}>
          {step === "preferences"
            ? "Find a practice"
            : step === "situations"
              ? "A situation to consider"
              : "Practices to try"}
        </Text>
        <Text style={styles.copy}>
          {step === "preferences"
            ? "Choose any areas you’d like to work on, or continue without choosing."
            : step === "situations"
              ? "Choose any that fit, or see suggestions without choosing."
              : "Suggestions based on your choices."}
        </Text>
        {step === "preferences" && (
          <>
            <TopicGrid selected={setupDiscovery} onToggle={togglePreference} />
            <Primary label="Continue" onPress={() => navigate("situations")} />
            <View style={styles.utility}>
              <Text accessibilityRole="header" style={styles.subheading}>
                Other ways to start
              </Text>
              <TextLink
                label="Browse all practices"
                arrow
                onPress={() => navigate("catalog")}
              />
              <View style={styles.divider} />
              <TextLink
                label="Import JSON backup"
                arrow
                onPress={() => navigate("restore")}
              />
            </View>
            <Text style={styles.privacy}>
              Your choices stay on this device.
            </Text>
          </>
        )}
        {step === "situations" && (
          <>
            <View style={styles.situations}>
              {(Object.keys(situationLabels) as SituationKey[]).map((key) => (
                <Choice
                  key={key}
                  label={situationLabels[key]}
                  selected={setupSituations.includes(key)}
                  onPress={() => toggleSituation(key)}
                  compact
                />
              ))}
            </View>
            <Primary
              label="See suggestions"
              onPress={() => navigate("suggestions")}
            />
          </>
        )}
        {step === "suggestions" && (
          <>
            {suggestions[0] ? (
              <>
                <View style={styles.recommendation}>
                  <Text
                    accessibilityRole="header"
                    style={styles.recommendationLabel}
                  >
                    Suggested practice
                  </Text>
                  <Text accessibilityRole="header" style={styles.practiceTitle}>
                    {suggestions[0].label}
                  </Text>
                  <Text style={styles.copy}>
                    {suggestions[0].todayReminder}
                  </Text>
                  <Primary
                    label="View practice"
                    onPress={() => viewPractice(suggestions[0].id)}
                  />
                </View>
                {suggestions.length > 1 && (
                  <View style={styles.alternatives}>
                    <Text accessibilityRole="header" style={styles.subheading}>
                      Other practices
                    </Text>
                    {suggestions.slice(1).map((practice) => (
                      <Pressable
                        key={practice.id}
                        accessibilityRole="button"
                        accessibilityLabel={practice.label}
                        onPress={() => viewPractice(practice.id)}
                        style={({ pressed }) => [
                          styles.alternative,
                          pressed && styles.pressed,
                        ]}
                      >
                        <Text style={styles.alternativeText}>
                          {practice.label}
                        </Text>
                        <Text
                          accessible={false}
                          importantForAccessibility="no"
                          style={styles.arrow}
                        >
                          ›
                        </Text>
                      </Pressable>
                    ))}
                  </View>
                )}
                <View style={styles.utility}>
                  <TextLink
                    label="Browse all practices"
                    arrow
                    onPress={() => navigate("catalog")}
                  />
                </View>
              </>
            ) : (
              <>
                <Text style={styles.copy}>
                  No suggestions from these choices right now. You can browse
                  available practices.
                </Text>
                <Primary
                  label="Browse all practices"
                  onPress={() => navigate("catalog")}
                />
              </>
            )}
          </>
        )}
        <ErrorText error={error} />
      </ScrollView>
    </SafeAreaFrame>
  );
}

export function SetupPreferencesScreen(props: M1ScreenProps) {
  return <SetupDiscoveryScreen {...props} step="preferences" />;
}

export function SetupSituationsScreen(props: M1ScreenProps) {
  return <SetupDiscoveryScreen {...props} step="situations" />;
}

export function SetupSuggestionsScreen(props: M1ScreenProps) {
  return <SetupDiscoveryScreen {...props} step="suggestions" />;
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.canvas },
  nav: {
    minHeight: 48,
    paddingHorizontal: spacing.lg,
    flexDirection: "row",
    alignItems: "center",
  },
  navEnd: { marginLeft: "auto" },
  scroll: { flex: 1 },
  content: {
    paddingHorizontal: spacing.lg,
    paddingTop: 14,
    paddingBottom: 25,
  },
  title: {
    color: colors.text,
    fontFamily: fonts.heading,
    fontSize: 34,
    lineHeight: 38,
    marginBottom: 12,
  },
  copy: {
    color: colors.muted,
    fontFamily: fonts.body,
    fontSize: 16,
    lineHeight: 23,
  },
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginTop: 22,
  },
  singleGrid: { flexDirection: "column" },
  gridCell: { width: "47%", flexGrow: 1 },
  fullCell: { width: "100%" },
  situations: { gap: 8, marginTop: 19 },
  choice: {
    minHeight: 60,
    justifyContent: "center",
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 13,
    paddingVertical: 10,
  },
  gridChoice: { flexGrow: 1 },
  situation: { minHeight: 52 },
  selected: {
    backgroundColor: colors.mint,
    borderColor: colors.action,
    borderWidth: 2,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  choiceText: {
    color: colors.text,
    fontFamily: fonts.body,
    fontSize: 15,
    lineHeight: 20,
  },
  selectedText: { fontFamily: fonts.strong },
  disabled: { opacity: 0.55 },
  primary: {
    marginTop: 18,
    minHeight: 50,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 13,
    paddingVertical: 9,
    backgroundColor: colors.action,
    borderRadius: 12,
  },
  primaryText: {
    color: colors.onAction,
    fontFamily: fonts.strong,
    fontSize: 16,
    textAlign: "center",
  },
  utility: {
    marginTop: 22,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: 13,
  },
  subheading: {
    fontFamily: fonts.strong,
    fontSize: 15,
    color: colors.muted,
    marginBottom: 4,
  },
  link: {
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    justifyContent: "center",
  },
  rowLink: { justifyContent: "space-between" },
  linkText: {
    color: colors.action,
    fontFamily: fonts.strong,
    fontSize: 15,
    flexShrink: 1,
  },
  arrow: { color: colors.action, fontFamily: fonts.strong, fontSize: 20 },
  divider: { height: 1, backgroundColor: colors.border },
  privacy: {
    color: colors.muted,
    fontFamily: fonts.body,
    fontSize: 13,
    marginTop: 12,
  },
  recommendation: {
    marginTop: 21,
    padding: 17,
    gap: 8,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.mint,
  },
  recommendationLabel: {
    color: colors.action,
    fontFamily: fonts.strong,
    fontSize: 14,
  },
  practiceTitle: {
    color: colors.text,
    fontFamily: fonts.heading,
    fontSize: 23,
    lineHeight: 28,
  },
  alternatives: { marginTop: 21, gap: 8 },
  alternative: {
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    backgroundColor: colors.surface,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  alternativeText: {
    color: colors.text,
    fontFamily: fonts.strong,
    fontSize: 15,
    flexShrink: 1,
  },
  pressed: { opacity: 0.78 },
});
