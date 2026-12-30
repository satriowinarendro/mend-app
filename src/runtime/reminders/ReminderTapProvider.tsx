import React, {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useRef,
} from "react";
import { useRootNavigationState, useRouter } from "expo-router";
import { reminderOpenBridge } from "./reminderOpenBridge";
import { resolveReminderGroup } from "./resolveReminderGroup";

const SessionContext = createContext<(() => string | null) | null>(null);

/**
 * This provider is mounted inside the protected storage boundary. The native
 * bridge is never read until setup is complete and navigation is ready.
 */
export function ReminderTapProvider({
  enabled,
  children,
}: {
  enabled: boolean;
  children?: ReactNode;
}) {
  const router = useRouter();
  const navigation = useRootNavigationState();
  const pending = useRef<string[]>([]);
  const seen = useRef(new Set<string>());
  const claim = useCallback(() => pending.current.shift() ?? null, []);

  useEffect(() => {
    if (!enabled || !navigation?.key) return;
    let active = true;
    let work = Promise.resolve();

    async function consume() {
      let opened: { generation: string } | null = null;
      try {
        const targets = await resolveReminderGroup(async () => {
          const group = await reminderOpenBridge.consume();
          if (!group || !active || seen.current.has(group.generation))
            return null;
          opened = group;
          seen.current.add(group.generation);
          if (seen.current.size > 128) {
            const oldest = seen.current.values().next().value;
            if (oldest) seen.current.delete(oldest);
          }
          return group.members;
        });
        // A duplicate or absent native response has no destination.
        const result = opened as { generation: string } | null;
        if (!active || !result) return;
        if (!targets.length) {
          router.replace("/today");
          return;
        }
        if (targets.length === 1 && targets[0].kind === "daily_check_in") {
          router.push({
            pathname: "/journal/[day]",
            params: { day: targets[0].day, quickCheckIn: "1" },
          });
          return;
        }
        pending.current.push(result.generation);
        router.push("/reminders");
      } catch {
        if (active && opened) router.replace("/today");
      }
    }

    function enqueue() {
      work = work.then(() => (active ? consume() : undefined));
    }
    const subscription = reminderOpenBridge.subscribe(enqueue);
    enqueue();
    return () => {
      active = false;
      subscription.remove();
    };
  }, [enabled, navigation?.key, router]);

  return (
    <SessionContext.Provider value={claim}>{children}</SessionContext.Provider>
  );
}

export function useReminderTapClaim() {
  const claim = useContext(SessionContext);
  if (!claim) throw new Error("ReminderTapProvider is required");
  return claim;
}
