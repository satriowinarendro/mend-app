import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Stack,
  useFocusEffect,
  useLocalSearchParams,
  usePreventRemove,
  useRouter,
} from "expo-router";
import * as Crypto from "expo-crypto";
import { StyleSheet, View } from "react-native";
import { ActionButton, Body, Heading, Screen } from "../../../components/ui";
import { isCalendarDay, localClock } from "../../../features/today/rules";
import type {
  JournalDay,
  JournalNeighbors,
} from "../../../features/journal/types";
import { useM1 } from "../../../runtime/M1Provider";
import { capacityServices } from "../../../runtime/capacityServices";
import { safetyFor, useNow } from "../../../screens/M1Shared";
import {
  JournalScreen,
  type JournalScreenHandle,
} from "../../../screens/journal/JournalScreen";
import {
  applyJournalCommand,
  journalNeighbors,
  readJournal,
  reserveJournalOffer,
} from "../../../storage/journalRepository";

interface Loaded {
  day: string;
  zone: string;
  entry: JournalDay | null;
  neighbors: JournalNeighbors;
}

export default function JournalRoute() {
  const params = useLocalSearchParams<{
    day?: string;
    quickCheckIn?: string;
  }>();
  const day =
    typeof params.day === "string" && isCalendarDay(params.day)
      ? params.day
      : null;
  const router = useRouter();
  const { state } = useM1();
  const now = useNow();
  const clock = localClock(now);
  const screen = useRef<JournalScreenHandle>(null);
  const generation = useRef(0);
  const consumedQuick = useRef<string | null>(null);
  const quickRequested = params.quickCheckIn === "1";
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [preventRemove, setPreventRemove] = useState(true);
  const replay = useRef<(() => void) | null>(null);

  usePreventRemove(preventRemove, ({ repeat }) => {
    const allow = () => {
      replay.current = repeat;
      setPreventRemove(false);
    };
    if (screen.current) screen.current.requestLeave(allow);
    else allow();
  });

  useEffect(() => {
    if (preventRemove || !replay.current) return;
    const next = replay.current;
    replay.current = null;
    next();
    // If the action did not remove this route, protect it again.
    const timer = setTimeout(() => setPreventRemove(true), 0);
    return () => clearTimeout(timer);
  }, [preventRemove]);

  useFocusEffect(
    useCallback(() => {
      // A retry recreates the focused read.
      void attempt;
      const request = ++generation.current;
      if (!day) return;
      let active = true;
      setFailed(false);
      void Promise.all([readJournal(day), journalNeighbors(day)])
        .then(([entry, neighbors]) => {
          if (active && request === generation.current) {
            setLoaded((previous) => ({
              day,
              entry,
              neighbors,
              zone:
                entry?.zone ??
                (previous?.day === day
                  ? previous.zone
                  : localClock(new Date()).zone),
            }));
          }
        })
        .catch(() => {
          if (active && request === generation.current) setFailed(true);
        });
      return () => {
        active = false;
        generation.current++;
      };
    }, [day, attempt]),
  );

  useEffect(() => {
    if (!quickRequested) return;
    // A delayed notification or midnight rollover must never open an old editor.
    if (!day || day !== clock.day) {
      router.replace("/today");
      return;
    }
    if (loaded?.day !== day || failed || consumedQuick.current === day) return;
    consumedQuick.current = day;
    router.setParams({ quickCheckIn: "" });
  }, [quickRequested, day, clock.day, loaded?.day, failed, router]);

  const refreshNeighbors = useCallback(() => {
    if (!day) return;
    const request = ++generation.current;
    void journalNeighbors(day)
      .then((neighbors) => {
        if (request === generation.current)
          setLoaded((previous) =>
            previous?.day === day ? { ...previous, neighbors } : previous,
          );
      })
      .catch(() => undefined);
  }, [day]);

  const close = useCallback(() => {
    if (router.canGoBack()) router.back();
    else router.replace("/today");
  }, [router]);

  return (
    <>
      <Stack.Screen
        options={{
          title: "Journal",
          headerShown: day !== clock.day || loaded?.day !== day,
          headerBackButtonMenuEnabled: false,
        }}
      />
      {quickRequested && day !== clock.day ? (
        <Screen>
          <Body>Returning to Today…</Body>
        </Screen>
      ) : !day ? (
        <Screen>
          <Heading>Journal unavailable</Heading>
          <Body>This date is unavailable.</Body>
          <ActionButton label="Back" onPress={close} />
        </Screen>
      ) : failed && loaded?.day !== day ? (
        <Screen>
          <Heading>Journal unavailable</Heading>
          <Body accessibilityLiveRegion="polite">
            The journal could not be loaded.
          </Body>
          <ActionButton
            label="Retry"
            onPress={() => setAttempt((value) => value + 1)}
          />
          <ActionButton label="Back" onPress={close} />
        </Screen>
      ) : loaded?.day !== day ? (
        <Screen>
          <Body>Loading journal…</Body>
        </Screen>
      ) : (
        <View style={styles.root}>
          {failed ? (
            <View style={styles.notice}>
              <Body accessibilityLiveRegion="polite">
                The journal could not be refreshed.
              </Body>
              <ActionButton
                label="Retry refresh"
                onPress={() => setAttempt((value) => value + 1)}
              />
            </View>
          ) : null}
          <JournalScreen
            key={day}
            initialQuickCheckIn={quickRequested && day === clock.day}
            ref={screen}
            day={day}
            today={clock.day}
            zone={loaded.zone}
            entry={loaded.entry}
            neighbors={loaded.neighbors}
            activeIds={state.activeIds}
            safety={safetyFor(state, now)}
            applyCommand={applyJournalCommand}
            capacityServices={capacityServices}
            makeId={Crypto.randomUUID}
            reserveOffer={reserveJournalOffer}
            onCommitted={refreshNeighbors}
            onDate={(date) =>
              router.replace({
                pathname: "/journal/[day]",
                params: { day: date },
              })
            }
            onClose={close}
            openPlan={() => router.push("/capture/plan")}
            findPractice={() =>
              router.push({
                pathname: "/[screen]",
                params: { screen: "catalog" },
              })
            }
          />
        </View>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  notice: { padding: 12, gap: 8 },
});
