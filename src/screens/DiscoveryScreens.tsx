import React, { useState } from "react";
import { Text, View } from "react-native";
import {
  FormTextInput as TextInput,
  KeyboardFlatList,
  SafeAreaFrame,
} from "../components/layout";
import {
  M1ScreenProps,
  Page,
  Copy,
  Section,
  Action,
  ErrorText,
  useNow,
  useWrite,
  safetyFor,
  styles,
  groupLabels,
} from "./M1Shared";
import {
  browseGroups,
  browsePractices,
  SituationKey,
  suggestPractices,
} from "../features/practices/catalog";
import { DISCOVERY_KEYS, DiscoveryKey } from "../features/practices/types";

export function DiscoveryScreen({
  state,
  dispatch,
  navigate,
  back,
  setupDiscovery,
  setSetupDiscovery,
}: M1ScreenProps) {
  const now = useNow();
  const safety = safetyFor(state, now);
  const [keys, setKeys] = useState<DiscoveryKey[]>(
    state.setupComplete ? state.discovery : (setupDiscovery ?? []),
  );
  const [situations, setSituations] = useState<SituationKey[]>([]);
  const [step, setStep] = useState<"preferences" | "situations" | "results">(
    "preferences",
  );
  const { busy, error, write } = useWrite(dispatch);
  const toggleKey = (key: DiscoveryKey) =>
    setKeys((prev) =>
      prev.includes(key) ? prev.filter((item) => item !== key) : [...prev, key],
    );
  const suggestions = suggestPractices(keys, situations, safety);
  async function savePreferences() {
    if (!state.setupComplete) {
      setSetupDiscovery?.(keys);
      setStep("situations");
      return;
    }
    if (await write({ type: "setDiscovery", keys })) setStep("situations");
  }
  return (
    <Page title="Find a practice">
      {step === "preferences" && (
        <>
          <Section title="What would you like to improve?">
            <Copy>
              Choose any that feel useful. You can change or clear these later.
            </Copy>
            {DISCOVERY_KEYS.map((key) => (
              <Action
                key={key}
                label={groupLabels[key]}
                selected={keys.includes(key)}
                onPress={() => toggleKey(key)}
              />
            ))}
          </Section>
          <Action
            primary
            label={
              state.setupComplete
                ? "Save preferences and continue"
                : "Continue with these preferences"
            }
            disabled={busy}
            onPress={() => void savePreferences()}
          />
          <Action
            label="Continue without changing preferences"
            onPress={() => {
              setKeys(state.setupComplete ? state.discovery : []);
              if (!state.setupComplete) setSetupDiscovery?.([]);
              setStep("situations");
            }}
          />
        </>
      )}
      {step === "situations" && (
        <>
          <Section title="A situation to consider">
            <Copy>Choose a situation if it fits, or skip this step.</Copy>
            {(Object.keys(situationLabels) as SituationKey[]).map((key) => (
              <Action
                key={key}
                label={situationLabels[key]}
                selected={situations.includes(key)}
                onPress={() =>
                  setSituations((prev) =>
                    prev.includes(key)
                      ? prev.filter((item) => item !== key)
                      : [...prev, key],
                  )
                }
              />
            ))}
          </Section>
          <Action
            primary
            label="See suggestions"
            onPress={() => setStep("results")}
          />
          <Action
            label="Back to preferences"
            onPress={() => setStep("preferences")}
          />
        </>
      )}
      {step === "results" && (
        <>
          <Section title="Suggestions">
            {suggestions.length === 0 && (
              <Copy>
                No suggestions from these choices right now. You can browse
                available practices.
              </Copy>
            )}
            {suggestions.map((practice, index) => (
              <Action
                key={practice.id}
                primary={index === 0}
                label={
                  (index === 0 ? "View suggestion - " : "View alternative - ") +
                  practice.label
                }
                onPress={() => {
                  if (!state.setupComplete) setSetupDiscovery?.(keys);
                  navigate("detail", { id: practice.id });
                }}
              />
            ))}
          </Section>
          <Action
            label="Back to situations"
            onPress={() => setStep("situations")}
          />
        </>
      )}
      <Action
        label="Browse all practices"
        onPress={() => {
          if (!state.setupComplete) setSetupDiscovery?.(keys);
          navigate("catalog");
        }}
      />
      <Action
        label="Close discovery"
        onPress={() => {
          if (!state.setupComplete) setSetupDiscovery?.([]);
          back();
        }}
      />
      <ErrorText error={error} />
    </Page>
  );
}

const situationLabels: Record<SituationKey, string> = {
  invitation: "I say yes before checking how a plan affects us.",
  workFatigue: "I go quiet when work gets tiring.",
  listenFirst: "I start solving things before I listen.",
  forgottenPromises: "I forget things I promised to do.",
  unevenPlanning: "One of us carries most of the planning.",
};

export function CatalogScreen({ state, navigate, params }: M1ScreenProps) {
  const now = useNow();
  const safety = safetyFor(state, now);
  const [query, setQuery] = useState("");
  const [group, setGroup] = useState<DiscoveryKey | null>(null);
  const groups = browseGroups(query, safety);
  const all = browsePractices(query, safety);
  const list = group ? (groups[group] ?? []) : all;
  return (
    <SafeAreaFrame edges={["left", "right", "bottom"]} style={styles.page}>
      <KeyboardFlatList
        style={styles.page}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        data={list}
        keyExtractor={(practice) => practice.id}
        ListHeaderComponent={
          <View style={styles.section}>
            <Text accessibilityRole="header" style={styles.title}>
              Browse practices
            </Text>
            <Text style={styles.label}>Search practices</Text>
            <TextInput
              accessibilityLabel="Search practices"
              style={styles.input}
              value={query}
              onChangeText={setQuery}
              placeholder="Search by practice"
            />
            <Section title="Browse groups">
              <Action
                label="All practices"
                selected={group === null}
                onPress={() => setGroup(null)}
              />
              {DISCOVERY_KEYS.map((key) => (
                <Action
                  key={key}
                  label={groupLabels[key]}
                  selected={group === key}
                  onPress={() => setGroup(key)}
                />
              ))}
            </Section>
            <Text accessibilityRole="header" style={styles.sectionTitle}>
              Practices
            </Text>
          </View>
        }
        ListEmptyComponent={
          <Copy>No matching practices. Try another search or group.</Copy>
        }
        renderItem={({ item }) => (
          <Action
            label={item.label}
            onPress={() =>
              navigate("detail", {
                id: item.id,
                slot: params?.slot,
                returnTo: params?.returnTo,
              })
            }
          />
        )}
      />
    </SafeAreaFrame>
  );
}
