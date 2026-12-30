import React, { useState } from "react";
import { Text, View } from "react-native";
import { FormTextInput as TextInput } from "../components/layout";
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
} from "./M1Shared";
import { canBrowsePractice, getPractice } from "../features/practices/catalog";
import { PracticeContext } from "../features/practices/types";

export function PracticesScreen({ state, navigate, dispatch }: M1ScreenProps) {
  const now = useNow();
  const safety = safetyFor(state, now);
  const { busy, error, write } = useWrite(dispatch);
  async function remove(id: string) {
    const ids = state.activeIds.filter((item) => item !== id);
    if (
      await write({
        type: "setPractices",
        ids,
        confirmed: true,
        expectedActiveIds: state.activeIds,
      })
    ) {
      setRemoving(null);
    }
  }
  const [removing, setRemoving] = useState<string | null>(null);
  const renderPractice = (id: string, slot: number) => {
    const practice = getPractice(id);
    if (!practice) return null;
    const visible = canBrowsePractice(practice, safety);
    return (
      <View key={id} style={styles.card}>
        <Copy>{visible ? practice.label : "Practice hidden during pause"}</Copy>
        {visible && (
          <Action
            label="View or edit"
            onPress={() => navigate("detail", { id, slot })}
          />
        )}
        <Action
          label="Change practice"
          onPress={() => navigate("catalog", { slot })}
        />
        {removing === id ? (
          <>
            <Copy>
              Remove this practice from Practicing now? Earlier records stay
              saved.
            </Copy>
            <Action label="Cancel removal" onPress={() => setRemoving(null)} />
            <Action
              label="Confirm removal"
              disabled={busy}
              onPress={() => void remove(id)}
            />
          </>
        ) : (
          <Action
            label="Remove from practicing"
            onPress={() => setRemoving(id)}
          />
        )}
      </View>
    );
  };
  return (
    <Page title="My practices">
      <Section title="Practicing now">
        {state.activeIds[0] ? (
          renderPractice(state.activeIds[0], 0)
        ) : (
          <Action
            primary
            label="Choose a main practice"
            onPress={() => navigate("catalog", { slot: 0 })}
          />
        )}
      </Section>
      <Section title="Also practicing">
        {state.activeIds
          .slice(1)
          .map((id, index) => renderPractice(id, index + 1))}
        {state.activeIds.length < 3 && (
          <Action
            label="Add a practice"
            onPress={() =>
              navigate("catalog", { slot: state.activeIds.length })
            }
          />
        )}
      </Section>
      <Section title="Saved for later">
        {state.savedIds.length === 0 && <Copy>No saved practices yet.</Copy>}
        {state.savedIds.map((id) => {
          const practice = getPractice(id);
          return practice && canBrowsePractice(practice, safety) ? (
            <Action
              key={id}
              label={practice.label}
              onPress={() => navigate("detail", { id })}
            />
          ) : null;
        })}
      </Section>
      <Action
        label="Personalize suggestions"
        onPress={() => navigate("discover")}
      />
      <Action
        label="Browse all practices"
        onPress={() => navigate("catalog")}
      />
      <ErrorText error={error} />
    </Page>
  );
}

type Proposal = {
  ids: string[];
  expected: string[];
  needsConfirmation: boolean;
};

// Moving an existing practice swaps slots and preserves both practices.
export function proposePracticeChange(
  active: string[],
  id: string,
  slot: number,
): Proposal | null {
  if (!Number.isInteger(slot) || slot < 0 || slot > active.length || slot > 2)
    return null;
  const ids = [...active];
  const previous = ids.indexOf(id);
  if (previous === slot) return null;
  if (previous >= 0) {
    if (slot >= ids.length) return null;
    [ids[previous], ids[slot]] = [ids[slot], ids[previous]];
  } else if (slot === ids.length) {
    ids.push(id);
  } else {
    ids[slot] = id;
  }
  return {
    ids,
    expected: [...active],
    needsConfirmation: slot < active.length || previous >= 0,
  };
}

export function PracticeDetailScreen({
  state,
  dispatch,
  navigate,
  back,
  params,
  setupDiscovery,
  setupHandoff,
}: M1ScreenProps) {
  const now = useNow();
  const safety = safetyFor(state, now);
  const practice = getPractice(params?.id ?? "");
  const [slot, setSlot] = useState<number | null>(params?.slot ?? null);
  const [proposal, setProposal] = useState<Proposal | null>(null);
  const [editing, setEditing] = useState(false);
  const [context, setContext] = useState<PracticeContext>(
    () => state.contexts[params?.id ?? ""] ?? {},
  );
  const { busy, error, write } = useWrite(dispatch);
  if (!practice || !canBrowsePractice(practice, safety)) {
    return (
      <Page title="Practice unavailable">
        <Copy>This practice is unavailable during the current pause.</Copy>
        <Action label="Back" onPress={back} />
      </Page>
    );
  }
  const existing = state.activeIds.indexOf(practice.id);
  const saved = existing >= 0 || state.savedIds.includes(practice.id);
  async function commit(change: Proposal) {
    const firstMain = !state.setupComplete && change.expected.length === 0;
    if (firstMain) setupHandoff?.arm(change.ids[0]);
    const ok = await write({
      type: "setPractices",
      ids: change.ids,
      confirmed: change.needsConfirmation,
      expectedActiveIds: change.expected,
      discovery: !state.setupComplete ? setupDiscovery : undefined,
    });
    if (!ok && firstMain) setupHandoff?.cancel();
    if (ok) {
      if (params?.returnTo === "finish-setup") navigate("finishSetup");
      else navigate("today");
    }
  }
  function choose(target: number) {
    if (!practice || busy) return;
    if (
      params?.returnTo === "finish-setup" &&
      (target !== state.activeIds.length || target > 2)
    )
      return;
    const change = proposePracticeChange(state.activeIds, practice.id, target);
    if (!change) return;
    if (change.needsConfirmation) setProposal(change);
    else void commit(change);
  }
  async function saveContext() {
    if (
      practice &&
      (await write({ type: "setPracticeContext", id: practice.id, context }))
    )
      setEditing(false);
  }
  return (
    <Page title="Practice details">
      <Section title={practice.label}>
        <Copy>
          Behavior: {state.contexts[practice.id]?.behavior || practice.label}
        </Copy>
        <Copy>
          Reminder: {state.contexts[practice.id]?.cue || practice.todayReminder}
        </Copy>
        {practice.preview && (
          <>
            <Copy>Example reason: {practice.preview.why}</Copy>
            <Copy>Example situation: {practice.preview.when}</Copy>
            <Copy>Example response: {practice.preview.response}</Copy>
          </>
        )}
        {state.contexts[practice.id]?.reason && (
          <Copy>Private reason: {state.contexts[practice.id]?.reason}</Copy>
        )}
        {state.contexts[practice.id]?.response && (
          <Copy>Private response: {state.contexts[practice.id]?.response}</Copy>
        )}
      </Section>
      {editing ? (
        <Section title="Private context">
          <Copy>These fields are optional and stay on this device.</Copy>
          {(["behavior", "reason", "cue", "response"] as const).map((field) => (
            <View key={field} style={styles.section}>
              <Text style={styles.label}>
                {field[0].toUpperCase() + field.slice(1)}
              </Text>
              <TextInput
                accessibilityLabel={field}
                style={styles.input}
                maxLength={1024}
                multiline
                value={context[field] ?? ""}
                placeholder={
                  field === "behavior"
                    ? practice.label
                    : field === "cue"
                      ? practice.todayReminder
                      : undefined
                }
                onChangeText={(value) =>
                  setContext((prev) => ({ ...prev, [field]: value }))
                }
              />
            </View>
          ))}
          <Action
            primary
            label="Save private context"
            disabled={busy}
            onPress={() => void saveContext()}
          />
          <Action
            label="Cancel editing"
            onPress={() => {
              setContext(state.contexts[practice.id] ?? {});
              setEditing(false);
            }}
          />
        </Section>
      ) : saved ? (
        <Action label="Edit private context" onPress={() => setEditing(true)} />
      ) : null}
      {proposal ? (
        <Section title="Confirm practice change">
          <Copy>
            Change the practicing slots? Earlier records and plans stay
            unchanged.
          </Copy>
          <Copy>
            {proposal.ids
              .map((id) => getPractice(id)?.label ?? "Practice")
              .join(" · ")}
          </Copy>
          <Action
            primary
            label="Confirm change"
            disabled={busy}
            onPress={() => void commit(proposal)}
          />
          <Action label="Cancel change" onPress={() => setProposal(null)} />
        </Section>
      ) : existing >= 0 ? (
        <Section title="Practicing now">
          <Copy>This practice is already active.</Copy>
          {existing > 0 && params?.returnTo !== "finish-setup" && (
            <Action
              label="Make this the main practice"
              disabled={busy}
              onPress={() => choose(0)}
            />
          )}
        </Section>
      ) : (
        <Section title="Start this practice">
          {params?.returnTo !== "finish-setup" &&
          params?.slot !== undefined &&
          params.slot < state.activeIds.length ? (
            <Action
              primary
              label="Review change"
              disabled={busy}
              onPress={() => choose(params.slot!)}
            />
          ) : state.activeIds.length < 3 ? (
            <Action
              primary
              label="Start this practice"
              disabled={busy}
              onPress={() => choose(params?.slot ?? state.activeIds.length)}
            />
          ) : params?.returnTo === "finish-setup" ? null : (
            <>
              <Copy>Choose which practice to replace.</Copy>
              {state.activeIds.map((id, index) => (
                <Action
                  key={id}
                  label={
                    "Replace " +
                    (getPractice(id) &&
                    canBrowsePractice(getPractice(id)!, safety)
                      ? getPractice(id)?.label
                      : "practice")
                  }
                  selected={slot === index}
                  onPress={() => setSlot(index)}
                />
              ))}
              {slot !== null && (
                <Action
                  primary
                  label="Review replacement"
                  disabled={busy}
                  onPress={() => choose(slot)}
                />
              )}
            </>
          )}
          {!saved && (
            <Action
              label="Save for later"
              disabled={busy}
              onPress={() =>
                void write({ type: "saveForLater", id: practice.id })
              }
            />
          )}
        </Section>
      )}
      <Action
        label="History"
        onPress={() => navigate("history", { id: practice.id })}
      />
      <Action label="Back" onPress={back} />
      <ErrorText error={error} />
    </Page>
  );
}
