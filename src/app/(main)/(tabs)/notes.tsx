import React, { useCallback, useRef, useState } from "react";
import { useFocusEffect, useRouter } from "expo-router";
import { TabFrame } from "../../../components/TabFrame";
import { ActionButton, Body, Screen } from "../../../components/ui";
import { localClock } from "../../../features/today/rules";
import { useNow } from "../../../screens/M1Shared";
import { JournalNotes } from "../../../screens/journal/JournalNotes";
import { listJournalSummaries } from "../../../storage/journalRepository";

export default function NotesRoute() {
  const router = useRouter();
  const today = localClock(useNow()).day;
  const [days, setDays] = useState<{ day: string; archived: boolean }[] | null>(
    null,
  );
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const generation = useRef(0);
  useFocusEffect(
    useCallback(() => {
      // A retry recreates the focused read.
      void attempt;
      const request = ++generation.current;
      setFailed(false);
      void listJournalSummaries({ includeArchived: true })
        .then((result) => {
          if (request === generation.current) setDays(result);
        })
        .catch(() => {
          if (request === generation.current) setFailed(true);
        });
      return () => {
        generation.current++;
      };
    }, [attempt]),
  );
  const openJournal = useCallback(
    (day: string) => {
      router.push({ pathname: "/journal/[day]", params: { day } });
    },
    [router],
  );
  return (
    <TabFrame>
      {failed ? (
        <Screen>
          <Body accessibilityLiveRegion="polite">
            Journal dates could not be loaded.
          </Body>
          <ActionButton
            label="Retry"
            onPress={() => setAttempt((value) => value + 1)}
          />
        </Screen>
      ) : days ? (
        <JournalNotes today={today} days={days} openJournal={openJournal} />
      ) : (
        <Screen>
          <Body>Loading notes…</Body>
        </Screen>
      )}
    </TabFrame>
  );
}
