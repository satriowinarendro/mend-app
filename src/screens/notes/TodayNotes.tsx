import React, { useCallback, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useFocusEffect } from "expo-router";
import type { NotePreview } from "../../features/notes/types";
import { colors, fonts, radius, spacing } from "../../theme";
import { noteDisplayTitle, noteMetadata } from "./notePresentation";

export function TodayNotes({
  enabled,
  paused,
  refreshKey,
  readNotes,
  openNote,
}: {
  enabled: boolean;
  paused: boolean;
  refreshKey?: number;
  readNotes: () => Promise<NotePreview[]>;
  openNote: (id: string) => void;
}) {
  const [notes, setNotes] = useState<NotePreview[]>([]);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useFocusEffect(
    useCallback(() => {
      void attempt;
      void refreshKey;
      if (!enabled || paused) {
        setNotes([]);
        return;
      }
      let active = true;
      setNotes([]);
      setFailed(false);
      void readNotes().then(
        (items) => {
          if (active)
            setNotes(
              items
                .filter(
                  (note) =>
                    note.kind === "ordinary" &&
                    !note.archived &&
                    note.pinned &&
                    note.showOnToday,
                )
                .slice(0, 3),
            );
        },
        () => {
          if (active) setFailed(true);
        },
      );
      return () => {
        active = false;
      };
    }, [enabled, paused, refreshKey, readNotes, attempt]),
  );
  if (!enabled || paused || (!notes.length && !failed)) return null;
  return (
    <View style={styles.section}>
      {failed ? (
        <Pressable
          accessibilityRole="button"
          onPress={() => setAttempt((value) => value + 1)}
          style={styles.row}
        >
          <Text style={styles.meta}>Notes could not be loaded. Retry</Text>
        </Pressable>
      ) : (
        notes.map((note) => (
          <Pressable
            key={note.id}
            accessibilityRole="button"
            accessibilityLabel={noteDisplayTitle(note)}
            accessibilityHint="Open pinned note"
            onPress={() => openNote(note.id)}
            style={({ pressed }) => [styles.row, pressed && styles.pressed]}
          >
            <View style={styles.text}>
              <Text style={styles.meta}>{noteMetadata(note)}</Text>
              <Text style={styles.title}>{noteDisplayTitle(note)}</Text>
            </View>
            <Text accessible={false} style={styles.arrow}>
              ›
            </Text>
          </Pressable>
        ))
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: spacing.sm },
  row: {
    minHeight: 64,
    padding: spacing.md,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
  },
  text: { flex: 1, gap: spacing.xs },
  title: { color: colors.text, fontFamily: fonts.strong, fontSize: 17 },
  meta: { color: colors.muted, fontFamily: fonts.body, fontSize: 14 },
  arrow: { color: colors.muted, fontSize: 24 },
  pressed: { opacity: 0.75 },
});
