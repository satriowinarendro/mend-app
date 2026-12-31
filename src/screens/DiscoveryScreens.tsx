import React, { useState } from "react";
import { Text, View } from "react-native";
import { useIsFocused, usePreventRemove } from "expo-router";
import {
  Action,
  Copy,
  ErrorText,
  Page,
  Section,
  safetyFor,
  styles,
  useNow,
  useWrite,
  type M1ScreenProps,
} from "./M1Shared";
import {
  suggestPractices,
  type SituationKey,
} from "../features/practices/catalog";
import { type DiscoveryKey } from "../features/practices/types";
import { situationLabels, TopicGrid } from "./SetupDiscoveryScreen";

type DiscoveryStep = "preferences" | "situations" | "suggestions";

function DiscoveryStepBackGuard({
  step,
  onBack,
}: {
  step: DiscoveryStep;
  onBack: () => void;
}) {
  const focused = useIsFocused();
  usePreventRemove(focused && step !== "preferences", ({ data, repeat }) => {
    const type = data.action.type;
    const count =
      (data.action.payload as { count?: number } | undefined)?.count ?? 1;
    if (type === "GO_BACK" || (type === "POP" && count === 1)) {
      onBack();
      return;
    }

    // Multi-screen and non-back navigation must leave discovery as requested.
    repeat();
  });
  return null;
}

function sameTopics(left: DiscoveryKey[], right: DiscoveryKey[]): boolean {
  return (
    left.length === right.length && left.every((key) => right.includes(key))
  );
}

export function DiscoveryScreen({
  state,
  dispatch,
  navigate,
  hasRouteHeader = false,
}: M1ScreenProps) {
  const now = useNow();
  const safety = safetyFor(state, now);
  const [keys, setKeys] = useState<DiscoveryKey[]>([...state.discovery]);
  const [situations, setSituations] = useState<SituationKey[]>([]);
  const [step, setStep] = useState<DiscoveryStep>("preferences");
  const { busy, error, write } = useWrite(dispatch);
  const hasTopicEdits = !sameTopics(keys, state.discovery);
  const suggestions = suggestPractices(keys, situations, safety);
  const canShowCue =
    !safety.contactPaused && !safety.fullPaused && !safety.rest;

  async function continueFromPreferences() {
    if (!hasTopicEdits) {
      setStep("situations");
      return;
    }
    if (await write({ type: "setDiscovery", keys })) setStep("situations");
  }

  function continueWithoutSaving() {
    setKeys([...state.discovery]);
    setStep("situations");
  }

  function goBackWithinDiscovery() {
    setStep((current) =>
      current === "suggestions"
        ? "situations"
        : current === "situations"
          ? "preferences"
          : current,
    );
  }

  function openCatalog() {
    navigate("catalog");
  }

  function toggleTopic(key: DiscoveryKey) {
    if (busy) return;
    setKeys((previous) =>
      previous.includes(key)
        ? previous.filter((item) => item !== key)
        : [...previous, key],
    );
  }

  function toggleSituation(key: SituationKey) {
    setSituations((previous) =>
      previous.includes(key)
        ? previous.filter((item) => item !== key)
        : [...previous, key],
    );
  }

  return (
    <>
      {hasRouteHeader ? (
        <DiscoveryStepBackGuard step={step} onBack={goBackWithinDiscovery} />
      ) : null}
      <Page title={hasRouteHeader ? undefined : "Find a practice"}>
        {step === "preferences" ? (
          <>
            <Section title="What would you like to improve?">
              <Copy>This is optional. Choose any topics that feel useful.</Copy>
              <TopicGrid
                selected={keys}
                onToggle={toggleTopic}
                disabled={busy}
              />
            </Section>
            <Action
              primary
              label={
                hasTopicEdits ? "Save preferences and continue" : "Continue"
              }
              disabled={busy}
              onPress={() => void continueFromPreferences()}
            />
            {hasTopicEdits ? (
              <Action
                label="Continue without saving"
                disabled={busy}
                onPress={continueWithoutSaving}
              />
            ) : null}
            {keys.length > 0 ? (
              <Action
                label="Clear all"
                disabled={busy}
                onPress={() => setKeys([])}
              />
            ) : null}
          </>
        ) : null}

        {step === "situations" ? (
          <>
            <Section title="A situation to consider">
              <Copy>Choose any that fit, or skip this optional step.</Copy>
              {(Object.keys(situationLabels) as SituationKey[]).map((key) => (
                <Action
                  key={key}
                  label={situationLabels[key]}
                  selected={situations.includes(key)}
                  onPress={() => toggleSituation(key)}
                />
              ))}
            </Section>
            <Action
              primary
              label="See suggestions"
              onPress={() => setStep("suggestions")}
            />
          </>
        ) : null}

        {step === "suggestions" ? (
          <>
            {suggestions.length === 0 ? (
              <Section title="Suggestions">
                <Copy>
                  No suggestions from these choices right now. You can browse
                  available practices.
                </Copy>
              </Section>
            ) : (
              <>
                <Section title="Suggested practice">
                  <View style={styles.card}>
                    <Text
                      accessibilityRole="header"
                      style={styles.sectionTitle}
                    >
                      {suggestions[0].label}
                    </Text>
                    {canShowCue ? (
                      <Text style={styles.copy}>
                        {suggestions[0].todayReminder}
                      </Text>
                    ) : null}
                    <Action
                      primary
                      label="View suggestion"
                      onPress={() =>
                        navigate("detail", { id: suggestions[0].id })
                      }
                    />
                  </View>
                </Section>
                {suggestions.length > 1 ? (
                  <Section title="Other options">
                    {suggestions.slice(1, 3).map((practice) => (
                      <Action
                        key={practice.id}
                        label={`View alternative: ${practice.label}`}
                        onPress={() => navigate("detail", { id: practice.id })}
                      />
                    ))}
                  </Section>
                ) : null}
              </>
            )}
          </>
        ) : null}

        <Action
          primary={step === "suggestions" && suggestions.length === 0}
          label="Browse all practices"
          disabled={busy}
          onPress={openCatalog}
        />
        {step === "preferences" ? <ErrorText error={error} /> : null}
      </Page>
    </>
  );
}
