import type { M1Command, M1State } from "../features/practices/types";

export type M1Snapshot =
  | { status: "loading"; state: null; error: null }
  | { status: "unavailable"; state: null; error: string }
  | { status: "ready"; state: M1State; error: string | null };

type Repository = {
  read: () => Promise<M1State>;
  apply: (command: M1Command) => Promise<M1State>;
  isPaused?: () => boolean;
};

const STORAGE_ERROR =
  "Protected storage is unavailable. Your existing data has not been replaced. Try again.";
const SAVE_ERROR = "The change could not be saved. Please try again.";
const RETRY_FAILURE_FEEDBACK_MS = 500;

export function createM1Store(repository: Repository) {
  let snapshot: M1Snapshot = { status: "loading", state: null, error: null };
  const listeners = new Set<() => void>();
  let busy = false;
  let pendingRefresh = false;
  let refreshPromise: Promise<void> | null = null;

  function publish(next: M1Snapshot) {
    snapshot = next;
    listeners.forEach((listener) => listener());
  }

  function finish() {
    busy = false;
    if (pendingRefresh) {
      pendingRefresh = false;
      void refresh();
    }
  }

  async function open(showRetryFeedback: boolean) {
    if (busy) return;
    busy = true;
    const startedAt = Date.now();
    publish({ status: "loading", state: null, error: null });
    try {
      const state = await repository.read();
      publish({ status: "ready", state, error: null });
    } catch {
      // A fast failure can otherwise be batched with the loading state, making
      // an explicit retry look like the button did nothing. Keep the existing
      // loading gate visible briefly on failure. Successful opens proceed at once.
      const elapsed = Math.max(0, Date.now() - startedAt);
      const remaining = RETRY_FAILURE_FEEDBACK_MS - elapsed;
      if (showRetryFeedback && remaining > 0)
        await new Promise<void>((resolve) => setTimeout(resolve, remaining));
      publish({ status: "unavailable", state: null, error: STORAGE_ERROR });
    } finally {
      finish();
    }
  }

  function refresh(): Promise<void> {
    if (snapshot.status !== "ready" || repository.isPaused?.())
      return Promise.resolve();
    if (busy) {
      pendingRefresh = true;
      return refreshPromise ?? Promise.resolve();
    }
    busy = true;
    const operation = async () => {
      try {
        const state = await Promise.resolve().then(() =>
          repository.isPaused?.() ? null : repository.read(),
        );
        if (!state) return;
        publish({ status: "ready", state, error: null });
      } catch {
        if (!repository.isPaused?.())
          publish({ status: "unavailable", state: null, error: STORAGE_ERROR });
      } finally {
        refreshPromise = null;
        finish();
      }
    };
    refreshPromise = operation();
    return refreshPromise;
  }

  async function dispatch(command: M1Command): Promise<boolean> {
    // A foreground refresh may be in flight. Wait for its authoritative read
    // before applying a user action. Duplicate concurrent writes are rejected.
    while (refreshPromise) await refreshPromise;
    if (busy || snapshot.status !== "ready") return false;
    busy = true;
    try {
      const state = await repository.apply(command);
      publish({ status: "ready", state, error: null });
      return true;
    } catch {
      if (snapshot.status === "ready")
        publish({ ...snapshot, error: SAVE_ERROR });
      return false;
    } finally {
      finish();
    }
  }

  return {
    getSnapshot: () => snapshot,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    initialize: () => open(false),
    retry: () =>
      snapshot.status === "unavailable" ? open(true) : Promise.resolve(),
    refresh,
    dispatch,
  };
}
