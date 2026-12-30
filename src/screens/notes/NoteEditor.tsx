import React, { useRef, useState } from "react";
import {
  Pressable,
  StyleSheet,
  Switch,
  Text,
  View,
  type TextInputInstance,
} from "react-native";
import { FormTextInput as TextInput } from "../../components/layout";
import {
  ActionButton,
  Body,
  Card,
  Heading,
  Screen,
  TextAction,
} from "../../components/ui";
import type { NoteDetail, NoteDraft } from "../../features/notes/types";
import { NoteConflict, saveNote } from "../../storage/noteRepository";
import { colors, fonts, radius, spacing } from "../../theme";
import { useNoteCommand } from "./useNoteCommand";
import type { EditorGuard } from "../plans/PlanEditor";

function Toggle({
  label,
  value,
  onChange,
  disabled,
}: {
  label: string;
  value: boolean;
  onChange: (value: boolean) => void;
  disabled: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{ checked: value, disabled }}
      disabled={disabled}
      onPress={() => onChange(!value)}
      style={({ pressed }) => [styles.toggle, pressed && styles.pressed]}
    >
      <Text style={styles.label}>{label}</Text>
      <View
        pointerEvents="none"
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        <Switch
          accessible={false}
          value={value}
          trackColor={{ true: colors.action, false: colors.border }}
        />
      </View>
    </Pressable>
  );
}

type Form = {
  body: string;
  tag: string;
  pinned: boolean;
  showOnToday: boolean;
};
function formFrom(note?: NoteDetail): Form {
  return {
    body: note?.body ?? "",
    tag: note?.tags.join(", ") ?? "",
    pinned: note?.pinned ?? false,
    showOnToday: note?.showOnToday ?? false,
  };
}

export function NoteEditor({
  initial,
  day,
  zone,
  onSaved,
  cancel,
  onGuardChange,
}: {
  initial?: NoteDetail;
  day: string;
  zone: string;
  onSaved: (note: NoteDetail) => void;
  cancel: () => void;
  onGuardChange: (guard: EditorGuard) => void;
}) {
  const [baseNote, setBaseNote] = useState(initial);
  const [baseline, setBaseline] = useState(() => formFrom(initial));
  const [form, setForm] = useState(baseline);
  const [revision, setRevision] = useState(initial?.revision);
  const [conflict, setConflict] = useState<{
    current: NoteDetail | null;
  } | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [discard, setDiscard] = useState(false);
  const inFlight = useRef(false);
  const bodyRef = useRef<TextInputInstance>(null);
  const command = useNoteCommand();
  const dirty = JSON.stringify(form) !== JSON.stringify(baseline);

  React.useEffect(() => {
    onGuardChange({ dirty, busy });
  }, [dirty, busy, onGuardChange]);
  React.useEffect(
    () => () => onGuardChange({ dirty: false, busy: false }),
    [onGuardChange],
  );

  function patch(value: Partial<Form>) {
    setForm((previous) => ({ ...previous, ...value }));
    setError("");
    setDiscard(false);
  }
  async function submit() {
    if (inFlight.current || conflict) return;
    if (!form.body.trim()) {
      setError("Write a few words first.");
      bodyRef.current?.focus();
      return;
    }
    const draft: NoteDraft = {
      ...(baseNote ? { id: baseNote.id, expectedRevision: revision } : {}),
      day: baseNote?.day ?? day,
      zone: baseNote?.zone ?? zone,
      body: form.body,
      title: baseNote?.title ?? null,
      category: baseNote?.category ?? null,
      tags: form.tag
        .split(",")
        .map((tag) => tag.trim())
        .filter(Boolean),
      pinned: form.pinned,
      showOnToday: form.pinned && form.showOnToday,
    };
    inFlight.current = true;
    setBusy(true);
    setError("");
    try {
      const note = await command(["save", draft], (id) => saveNote(draft, id));
      onSaved(note);
    } catch (cause) {
      if (cause instanceof NoteConflict)
        setConflict({ current: cause.current });
      else
        setError(
          "The note could not be saved. Your draft is still here. Try again.",
        );
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  function resolveConflict(keepDraft: boolean) {
    const current = conflict?.current;
    if (!current || current.archived || current.kind !== "ordinary") return;
    const saved = formFrom(current);
    setBaseNote(current);
    setBaseline(saved);
    setRevision(current.revision);
    if (!keepDraft) setForm(saved);
    setConflict(null);
    setError("");
  }

  return (
    <Screen>
      <Heading>{initial ? "Edit note" : "Save a note"}</Heading>
      {conflict ? (
        <Card>
          <Heading>Review note changes</Heading>
          <Body>
            This note changed elsewhere. Review the saved version before
            choosing what to keep.
          </Body>
          <Text style={styles.label}>Saved version</Text>
          <Body>
            {conflict.current?.body || "This note is no longer available."}
          </Body>
          <Text style={styles.label}>Your draft</Text>
          <Body>{form.body}</Body>
          {conflict.current &&
          !conflict.current.archived &&
          conflict.current.kind === "ordinary" ? (
            <>
              <ActionButton
                label="Keep my draft"
                onPress={() => resolveConflict(true)}
              />
              <TextAction
                label="Use saved version"
                onPress={() => resolveConflict(false)}
              />
            </>
          ) : (
            <TextAction label="Return to note" onPress={cancel} />
          )}
        </Card>
      ) : (
        <>
          <Text style={styles.label}>Note</Text>
          <TextInput
            ref={bodyRef}
            accessibilityLabel="Note"
            multiline
            editable={!busy}
            value={form.body}
            onChangeText={(body) => patch({ body })}
            placeholder="A detail to remember…"
            placeholderTextColor={colors.muted}
            selectionColor={colors.action}
            style={styles.bodyInput}
          />
          <Text style={styles.label}>Tag (optional)</Text>
          <TextInput
            accessibilityLabel="Tag (optional)"
            accessibilityHint="Separate multiple tags with commas."
            editable={!busy}
            value={form.tag}
            onChangeText={(tag) => patch({ tag })}
            placeholderTextColor={colors.muted}
            style={styles.input}
          />
          <Toggle
            label="Pin in Notes"
            value={form.pinned}
            disabled={busy}
            onChange={(pinned) =>
              patch({ pinned, showOnToday: pinned && form.showOnToday })
            }
          />
          {form.pinned ? (
            <Toggle
              label="Also show on Today"
              value={form.showOnToday}
              disabled={busy}
              onChange={(showOnToday) => patch({ showOnToday })}
            />
          ) : null}
          {error ? (
            <Body accessibilityLiveRegion="polite" style={styles.error}>
              {error}
            </Body>
          ) : null}
          {discard ? (
            <Card>
              <Body>Discard your changes?</Body>
              <ActionButton label="Discard changes" onPress={cancel} />
              <TextAction
                label="Keep editing"
                onPress={() => setDiscard(false)}
              />
            </Card>
          ) : (
            <>
              <ActionButton
                label={busy ? "Saving…" : "Save note"}
                disabled={busy}
                onPress={() => void submit()}
              />
              <TextAction
                label="Cancel"
                disabled={busy}
                onPress={() => (dirty ? setDiscard(true) : cancel())}
              />
            </>
          )}
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  label: { color: colors.text, fontFamily: fonts.strong, fontSize: 16 },
  input: {
    minHeight: 48,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.control,
    paddingHorizontal: spacing.base,
    paddingVertical: spacing.sm,
    color: colors.text,
    fontFamily: fonts.body,
    fontSize: 16,
    backgroundColor: colors.surface,
  },
  bodyInput: {
    minHeight: 180,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.card,
    padding: spacing.base,
    color: colors.text,
    fontFamily: fonts.body,
    fontSize: 17,
    lineHeight: 26,
    textAlignVertical: "top",
    backgroundColor: colors.surface,
  },
  toggle: {
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.base,
  },
  pressed: { opacity: 0.75 },
  error: { color: colors.destructive },
});
