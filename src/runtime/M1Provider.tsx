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
  const [attempt, setAttempt] = useState(0);
  const snapshot = useSyncExternalStore(
    store.subscribe,
    store.getSnapshot,
    store.getSnapshot,
  );

  useEffect(() => {
    void store.initialize();
  }, [attempt, store]);

  useEffect(() => {
    const dayAndOffset = () => {
      const now = new Date();
      return localClock(now).day + "/" + now.getTimezoneOffset();
    };
    let calendar = dayAndOffset();
    const checkCalendar = () => {
      const next = dayAndOffset();
      if (next !== calendar) {
        calendar = next;
        void store.refresh();
      }
    };
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") {
        calendar = dayAndOffset();
        void store.refresh();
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
    return <>{fallback(error, () => setAttempt((value) => value + 1))}</>;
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
