import type { M1Command, M1State } from "../features/practices/types";

export type M1Snapshot =
  | { status: "loading"; state: null; error: null }
  | { status: "unavailable"; state: null; error: string }
  | { status: "ready"; state: M1State; error: string | null };

type Repository = {
  read: () => Promise<M1State>;
  apply: (command: M1Command) => Promise<M1State>;
};

const STORAGE_ERROR =
  "Protected storage is unavailable. Your existing data has not been replaced. Try again.";
const SAVE_ERROR = "The change could not be saved. Please try again.";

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

  async function initialize() {
    if (busy) return;
    busy = true;
    publish({ status: "loading", state: null, error: null });
    try {
      const state = await repository.read();
      publish({ status: "ready", state, error: null });
    } catch {
      publish({ status: "unavailable", state: null, error: STORAGE_ERROR });
    } finally {
      finish();
    }
  }

  function refresh(): Promise<void> {
    if (snapshot.status !== "ready") return Promise.resolve();
    if (busy) {
      pendingRefresh = true;
      return refreshPromise ?? Promise.resolve();
    }
    busy = true;
    const operation = async () => {
      try {
        const state = await Promise.resolve().then(repository.read);
        publish({ status: "ready", state, error: null });
      } catch {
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
    initialize,
    refresh,
    dispatch,
  };
}
