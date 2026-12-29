import React, {
  createContext,
  type ReactNode,
  useContext,
  useEffect,
  useState,
  useSyncExternalStore,
} from "react";
import { AppState } from "react-native";
import { localClock } from "../features/today/rules";
import { applyM1Command, readM1State } from "../storage/m1Repository";
import { createM1Store } from "./m1Store";
import { reconcileReminders } from "./reminders/reminderCoordinator";

type Store = ReturnType<typeof createM1Store>;
const StoreContext = createContext<Store | null>(null);

export function M1Provider({
  children,
  fallback,
}: {
  children: ReactNode;
  fallback: (error: string | null, retry: () => void) => ReactNode;
}) {
  const [store] = useState(() =>
    createM1Store({ read: readM1State, apply: applyM1Command }),
  );
  const snapshot = useSyncExternalStore(
    store.subscribe,
    store.getSnapshot,
    store.getSnapshot,
  );

  useEffect(() => {
    void store.initialize();
  }, [store]);

  const storageReady = snapshot.status === "ready";
  useEffect(() => {
    if (storageReady) void reconcileReminders();
  }, [storageReady]);

  useEffect(() => {
    const dayAndOffset = () => {
      const now = new Date();
      const clock = localClock(now);
      return clock.day + "/" + clock.zone + "/" + now.getTimezoneOffset();
    };
    let calendar = dayAndOffset();
    const checkCalendar = () => {
      const next = dayAndOffset();
      if (next !== calendar) {
        calendar = next;
        void store.refresh();
        if (
          AppState.currentState !== "background" &&
          AppState.currentState !== "inactive"
        )
          void reconcileReminders();
      }
    };
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") {
        calendar = dayAndOffset();
        void store.refresh();
        void reconcileReminders();
      }
    });
    const timer = setInterval(checkCalendar, 15000);
    return () => {
      subscription.remove();
      clearInterval(timer);
    };
  }, [store]);

  if (snapshot.status !== "ready") {
    const error = snapshot.status === "unavailable" ? snapshot.error : null;
    return <>{fallback(error, () => void store.retry())}</>;
  }
  return (
    <StoreContext.Provider value={store}>{children}</StoreContext.Provider>
  );
}

export function useM1() {
  const store = useContext(StoreContext);
  if (!store) throw new Error("M1Provider is required");
  const snapshot = useSyncExternalStore(
    store.subscribe,
    store.getSnapshot,
    store.getSnapshot,
  );
  if (snapshot.status !== "ready") throw new Error("M1 storage is not ready");
  return {
    state: snapshot.state,
    dispatch: store.dispatch,
    error: snapshot.error,
    status: snapshot.status,
  };
}
