import React, { useCallback, useEffect, useState } from "react";
import { useRouter } from "expo-router";
import { SafeAreaFrame } from "../../../components/layout";
import { StyleSheet } from "react-native";
import type { NotePreview } from "../../../features/notes/types";
import { localClock } from "../../../features/today/rules";
import { useNow } from "../../../screens/M1Shared";
import { NotesBrowser } from "../../../screens/notes/NotesBrowser";
import {
  clearArchiveSearch,
  readArchiveSearch,
} from "../../../screens/notes/archiveSearch";
import { colors } from "../../../theme";

export default function NoteArchiveRoute() {
  const router = useRouter();
  const today = localClock(useNow()).day;
  const [initialSearch] = useState(readArchiveSearch);
  useEffect(() => {
    clearArchiveSearch();
  }, []);
  const openNote = useCallback(
    (note: NotePreview, matches?: number) => {
      if (note.kind === "journal") {
        router.push({ pathname: "/journal/[day]", params: { day: note.day } });
      } else {
        router.push({
          pathname: "/note/[id]",
          params: {
            id: note.id,
            ...(matches !== undefined ? { matches: String(matches) } : {}),
          },
        });
      }
    },
    [router],
  );
  const openJournal = useCallback(
    (day: string) => {
      router.push({ pathname: "/journal/[day]", params: { day } });
    },
    [router],
  );
  const goBack = useCallback(() => router.back(), [router]);

  return (
    <SafeAreaFrame
      edges={["top", "left", "right", "bottom"]}
      style={styles.root}
    >
      <NotesBrowser
        archived
        initialSearch={initialSearch}
        today={today}
        openNote={openNote}
        openJournal={openJournal}
        goBack={goBack}
      />
    </SafeAreaFrame>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.canvas },
});
