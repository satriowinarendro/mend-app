import React, { useState } from "react";
import { FlatList, StyleSheet, View } from "react-native";
import { ActionButton, Body, Heading, TextAction } from "../../components/ui";
import { spacing } from "../../theme";

export interface JournalNotesProps {
  today: string;
  days: { day: string; archived: boolean }[];
  openJournal: (day: string) => void;
}

export function formatJournalDay(day: string) {
  return new Date(day + "T12:00:00").toLocaleDateString(undefined, {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
  });
}

export function JournalNotes({ today, days, openJournal }: JournalNotesProps) {
  const [journal, setJournal] = useState(false);
  if (!journal)
    return (
      <View style={styles.content}>
        <Heading>Notes</Heading>
        <ActionButton label="Journal" onPress={() => setJournal(true)} />
      </View>
    );
  return (
    <FlatList
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={styles.content}
      data={days.filter((item) => item.day !== today)}
      keyExtractor={(item) => item.day}
      ListHeaderComponent={
        <View style={styles.content}>
          <Heading>Journal</Heading>
          <ActionButton
            label="Today’s journal"
            onPress={() => openJournal(today)}
          />
          <Body>Saved dates</Body>
        </View>
      }
      ListEmptyComponent={<Body>No earlier journal dates yet.</Body>}
      renderItem={({ item }) => (
        <TextAction
          label={`${formatJournalDay(item.day)}${item.archived ? " · Archived" : ""}`}
          onPress={() => openJournal(item.day)}
        />
      )}
      ListFooterComponent={
        <TextAction label="Back to Notes" onPress={() => setJournal(false)} />
      }
    />
  );
}

const styles = StyleSheet.create({
  content: {
    padding: spacing.lg,
    gap: spacing.base,
    paddingBottom: spacing.xl,
  },
});
