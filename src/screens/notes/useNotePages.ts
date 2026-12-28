import { useCallback, useRef, useState } from "react";
import { useFocusEffect } from "expo-router";
import type { NoteListQuery, NotePage } from "../../features/notes/types";
import { listNotes } from "../../storage/noteRepository";

const PAGE_SIZE = 30;

interface LoadedPages {
  key: string;
  pages: NotePage[];
}

export function useNotePages(query: NoteListQuery, compact: boolean) {
  const key = JSON.stringify(query);
  const result = useRef<LoadedPages | null>(null);
  const generation = useRef(0);
  const busy = useRef(false);
  const [loaded, setLoaded] = useState<LoadedPages | null>(null);
  const [failure, setFailure] = useState<"load" | "more" | "refresh" | null>(
    null,
  );
  const [loadingMore, setLoadingMore] = useState(false);
  const [attempt, setAttempt] = useState(0);

  const publish = useCallback((value: LoadedPages) => {
    result.current = value;
    setLoaded(value);
  }, []);

  useFocusEffect(
    useCallback(() => {
      void attempt;
      const request = ++generation.current;
      const previous = result.current;
      const pageCount = previous?.key === key ? previous.pages.length : 1;
      busy.current = true;
      setLoadingMore(false);
      setFailure(null);

      // Refresh all previously loaded pages on return from a detail. Keeping
      // the old list mounted preserves the scroll position during the read.
      void (async () => {
        const pages: NotePage[] = [];
        let cursor: NotePage["nextCursor"] = null;
        for (let index = 0; index < pageCount; index++) {
          const page = await listNotes({
            ...query,
            limit: compact && index === 0 ? 3 : PAGE_SIZE,
            cursor: cursor ?? undefined,
          });
          if (request !== generation.current) return;
          pages.push(page);
          cursor = page.nextCursor;
          if (!cursor) break;
        }
        if (request === generation.current) publish({ key, pages });
      })()
        .catch(() => {
          if (request === generation.current) {
            setFailure(previous?.key === key ? "refresh" : "load");
          }
        })
        .finally(() => {
          if (request === generation.current) busy.current = false;
        });

      return () => {
        generation.current++;
        busy.current = false;
      };
    }, [attempt, compact, key, publish, query]),
  );

  const loadMore = useCallback(() => {
    const current = result.current;
    const cursor = current?.pages.at(-1)?.nextCursor;
    if (busy.current || !current || current.key !== key || !cursor) return;
    const request = generation.current;
    busy.current = true;
    setLoadingMore(true);
    setFailure(null);
    void listNotes({ ...query, limit: PAGE_SIZE, cursor })
      .then((page) => {
        if (request === generation.current) {
          publish({ key, pages: [...current.pages, page] });
        }
      })
      .catch(() => {
        if (request === generation.current) setFailure("more");
      })
      .finally(() => {
        if (request === generation.current) {
          busy.current = false;
          setLoadingMore(false);
        }
      });
  }, [key, publish, query]);

  const retry = useCallback(() => setAttempt((value) => value + 1), []);
  return {
    pages: loaded?.key === key ? loaded.pages : null,
    failure,
    loadingMore,
    loadMore,
    retry,
  };
}
