import React, { useEffect, useRef, useState } from "react";
import type { CapacityEvent } from "../../features/journal/types";
import type { CapacityServices } from "./capacityServices";
import { CapacityPicker } from "./CapacityPicker";
import { formatCapacityTime } from "./capacityTime";
import { useCapacityFlow } from "./useCapacityFlow";
import { ActionButton, Body } from "../../components/ui";
import { View } from "react-native";

export function TodayCapacity({
  day,
  enabled,
  refreshKey,
  services,
  makeId,
  plansPresent,
  pause,
  reminderAction,
  renderContent,
}: {
  day: string;
  enabled: boolean;
  refreshKey?: number;
  services: CapacityServices;
  makeId: () => string;
  plansPresent: boolean;
  pause: () => void;
  reminderAction?: React.ReactNode;
  renderContent: (capacity: React.ReactNode) => React.ReactNode;
}) {
  const [loaded, setLoaded] = useState<{
    day: string;
    events: CapacityEvent[];
  } | null>(null);
  const [failedKey, setFailedKey] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const requestKey = JSON.stringify([day, refreshKey, attempt]);
  const failed = failedKey === requestKey;
  const generation = useRef(0);
  useEffect(() => {
    if (!enabled) return;
    const request = ++generation.current;
    let active = true;
    void Promise.resolve()
      .then(() => services.readEvents(day))
      .then((events) => {
        if (active && generation.current === request) {
          setLoaded({ day, events });
          setFailedKey(null);
        }
      })
      .catch(() => {
        if (active && generation.current === request) setFailedKey(requestKey);
      });
    return () => {
      active = false;
    };
  }, [day, enabled, requestKey, services]);

  const flow = useCapacityFlow({
    day,
    today: day,
    events: loaded?.day === day ? loaded.events : [],
    makeId,
    services,
    visible: enabled,
    inTabs: true,
    onConflict: () => {
      const request = ++generation.current;
      void services
        .readEvents(day)
        .then((events) => {
          if (request === generation.current) setLoaded({ day, events });
        })
        .catch(() => {
          if (request === generation.current) setFailedKey(requestKey);
        });
    },
    onResult: (entry) => {
      generation.current++;
      setFailedKey(null);
      setLoaded({
        day: entry?.day ?? day,
        events: entry?.capacityEvents ?? [],
      });
    },
  });
  const latest = flow.latest;
  return (
    <View style={{ flex: 1 }}>
      {renderContent(
        <>
          <View>
            <CapacityPicker
              mode={plansPresent ? "plans" : "today"}
              onSelect={flow.log}
              onPause={pause}
              latest={
                latest
                  ? {
                      timeLabel: formatCapacityTime(
                        latest.recordedAt,
                        latest.zone,
                        latest.offsetMinutes,
                      ),
                      level: latest.level,
                    }
                  : undefined
              }
              onInspectLatest={
                latest
                  ? () => flow.open({ kind: "edit", event: latest })
                  : undefined
              }
              onAddThought={
                latest
                  ? () => flow.open({ kind: "thought", event: latest })
                  : undefined
              }
            />
            {reminderAction}
          </View>
          {failed ? (
            <>
              <Body accessibilityLiveRegion="polite">
                Capacity could not be loaded.
              </Body>
              <ActionButton
                label="Retry"
                onPress={() => setAttempt((value) => value + 1)}
              />
            </>
          ) : null}
          {flow.visibleError}
        </>,
      )}
      {flow.notification}
      {flow.overlay}
    </View>
  );
}
