import React, { useCallback, useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import { Body, TextAction } from "../../components/ui";
import type { PlanNoteLink } from "../../features/notes/types";
import { applyNoteCommand, readPlanNotes } from "../../storage/noteRepository";
import { colors, spacing } from "../../theme";
import { useNoteCommand } from "./useNoteCommand";

export function PlanNoteLinks({ planId }: { planId: string }) {
  const router = useRouter();
  const command = useNoteCommand();
  const [notes, setNotes] = useState<PlanNoteLink[]>([]);
  const [attempt, setAttempt] = useState(0);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const inFlight = useRef(false);

  useFocusEffect(
    useCallback(() => {
      void attempt;
      let active = true;
      void readPlanNotes(planId).then(
        (items) => {
          if (active) {
            setNotes(items);
            setError("");
          }
        },
        () => {
          if (active) {
            setNotes([]);
            setError("Linked notes could not be loaded.");
          }
        },
      );
      return () => {
        active = false;
      };
    }, [planId, attempt]),
  );

  async function unlink(note: PlanNoteLink) {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setError("");
    const action = {
      type: "unlink" as const,
      noteId: note.id,
      expectedRevision: note.revision,
      planId,
    };
    try {
      await command(action, (id) => applyNoteCommand({ ...action, id }));
      setNotes((previous) => previous.filter((item) => item.id !== note.id));
      setAttempt((value) => value + 1);
    } catch {
      setError("The note could not be unlinked. Refresh and try again.");
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  if (!notes.length && !error) return null;
  return (
    <View style={styles.section}>
      {notes.map((note, index) => (
        <View key={note.id} style={styles.row}>
          <TextAction
            label={
              notes.length > 1
                ? "Open linked note " + (index + 1)
                : "Open linked note"
            }
            onPress={() =>
              note.kind === "journal"
                ? router.push({
                    pathname: "/journal/[day]",
                    params: { day: note.day },
                  })
                : router.push({
                    pathname: "/note/[id]",
                    params: { id: note.id },
                  })
            }
          />
          <TextAction
            label="Unlink note"
            disabled={busy}
            onPress={() => void unlink(note)}
          />
        </View>
      ))}
      {error ? (
        <>
          <Body accessibilityLiveRegion="polite">{error}</Body>
          <TextAction
            label="Retry linked notes"
            onPress={() => setAttempt((value) => value + 1)}
          />
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: spacing.sm },
  row: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
});
