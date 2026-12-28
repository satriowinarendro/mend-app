import React, { useCallback } from "react";
import { useRouter } from "expo-router";
import { TabFrame } from "../../../components/TabFrame";
import { localClock } from "../../../features/today/rules";
import type { NotePreview } from "../../../features/notes/types";
import { useNow } from "../../../screens/M1Shared";
import { NotesBrowser } from "../../../screens/notes/NotesBrowser";
import { prepareArchiveSearch } from "../../../screens/notes/archiveSearch";

export default function NotesRoute() {
  const router = useRouter();
  const today = localClock(useNow()).day;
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
  const openArchive = useCallback(
    (search?: string) => {
      prepareArchiveSearch(search);
      router.push("/notes/archive");
    },
    [router],
  );

  return (
    <TabFrame>
      <NotesBrowser
        today={today}
        openNote={openNote}
        openJournal={openJournal}
        openArchive={openArchive}
      />
    </TabFrame>
  );
}
