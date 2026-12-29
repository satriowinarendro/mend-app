import React, { useEffect, useState } from "react";
import { Image } from "expo-image";
import {
  M1ScreenProps,
  Page,
  Copy,
  Section,
  Action,
  ErrorText,
  useNow,
  useWrite,
  safetyFor,
  styles,
} from "./M1Shared";
import { PauseScope } from "../features/practices/types";
import {
  dayTypeFor,
  localClock,
  todayCue,
  windowAt,
  windowsForDay,
  remainingWindows,
} from "../features/today/rules";
import { View, Text, ScrollView, StyleSheet } from "react-native";
import { colors, fonts, spacing } from "../theme";
import type { TodayPlans } from "../features/plans/types";
import { projectTodayPlans } from "../features/plans/projection";
import { TodayPlanHero, TodayPlanSummary } from "./plans/TodayPlans";
import { TodayNotes } from "./notes/TodayNotes";
import type { NotePreview } from "../features/notes/types";
import { TodayCapacity } from "./capacity/TodayCapacity";
import type { CapacityServices } from "./capacity/capacityServices";

export function WelcomeScreen({
  dispatch,
  navigate,
  setSetupDiscovery,
}: M1ScreenProps) {
  const { busy, error, write } = useWrite(dispatch);
  function open(route: "discover" | "catalog" | "restore") {
    setSetupDiscovery?.([]);
    navigate(route);
  }
  async function enter() {
    if (await write({ type: "completeSetup" })) navigate("today");
  }
  return (
    <Page title="Welcome to Mend">
      <Copy>
        A private space to practice everyday actions. You can start without
        answering questions or enabling reminders.
      </Copy>
      <Section title="Your privacy">
        <Copy>
          Your information stays on this device. A backup file is readable by
          anyone who has it. Help is always available.
        </Copy>
      </Section>
      <Action
        primary
        label="Skip to Today"
        disabled={busy}
        onPress={() => void enter()}
      />
      <Action
        label="Find a practice"
        disabled={busy}
        onPress={() => open("discover")}
      />
      <Action
        label="Browse all practices"
        disabled={busy}
        onPress={() => open("catalog")}
      />
      <Action
        label="Import JSON backup"
        disabled={busy}
        onPress={() => open("restore")}
      />
      <ErrorText error={error} />
    </Page>
  );
}

const landscapes = {
  morning: require("../../docs/design/landscapes/morning.svg"),
  lunch: require("../../docs/design/landscapes/afternoon.svg"),
  afterWork: require("../../docs/design/landscapes/after-work.svg"),
  evening: require("../../docs/design/landscapes/night.svg"),
};

export interface TodayScreenProps extends M1ScreenProps {
  now?: Date;
  readPlans?: (day: string) => Promise<TodayPlans>;
  refreshKey?: number;
  enabled?: boolean;
  openPlan?: (ref: string) => void;
  openPlans?: (day: string, section?: "open") => void;
  openJournal?: (day: string) => void;
  readNotes?: () => Promise<NotePreview[]>;
  openNote?: (id: string) => void;
  capacityServices?: CapacityServices;
  capacityMakeId?: () => string;
}

const noPlanAction = () => undefined;

export function TodayScreen({
  state,
  navigate,
  now: fixedNow,
  readPlans,
  refreshKey,
  enabled = true,
  openPlan = noPlanAction,
  openPlans = noPlanAction,
  openJournal,
  readNotes,
  openNote,
  capacityServices,
  capacityMakeId,
}: TodayScreenProps) {
  const clockNow = useNow();
  const now = fixedNow ?? clockNow;
  const clock = localClock(now);
  const safety = safetyFor(state, now);
  const cue = todayCue(state, now);
  const paused = safety.contactPaused || safety.fullPaused || safety.rest;
  const window =
    windowAt(clock.minute, windowsForDay(now, state.dayChoice)) ?? "morning";
  const windowLabels = {
    morning: "Morning",
    lunch: "Lunch",
    afterWork: "After work",
    evening: "Evening",
  };
  const [attempt, setAttempt] = useState(0);
  const requestKey = JSON.stringify([
    clock.day,
    clock.zone,
    clock.offsetMinutes,
    refreshKey,
    attempt,
  ]);
  const [result, setResult] = useState<{
    key: string;
    value: TodayPlans;
  } | null>(null);
  const [failedKey, setFailedKey] = useState<string | null>(null);
  useEffect(() => {
    if (!enabled || !readPlans) return;
    let active = true;
    void (async () => {
      try {
        const value = await readPlans(clock.day);
        if (active) setResult({ key: requestKey, value });
      } catch {
        if (active) setFailedKey(requestKey);
      }
    })();
    return () => {
      active = false;
    };
  }, [enabled, readPlans, clock.day, requestKey]);
  const value = enabled && result?.key === requestKey ? result.value : null;
  const projection = value ? projectTodayPlans(value, clock.day, now) : null;
  const hero = projection?.hero;
  const failed = enabled && failedKey === requestKey;

  const summary =
    projection &&
    (projection.dayTotal > 0 ||
      projection.earlierPromises.length > 0 ||
      projection.catchUpPending) ? (
      <TodayPlanSummary
        projection={projection}
        now={now}
        day={clock.day}
        openPlan={openPlan}
        openPlans={openPlans}
      />
    ) : null;
  const content = (capacity: React.ReactNode) => (
    <ScrollView
      style={todayStyles.page}
      contentContainerStyle={todayStyles.content}
      contentInsetAdjustmentBehavior="automatic"
    >
      <View style={todayStyles.titleRow}>
        <Text accessibilityRole="header" style={styles.title}>
          Today
        </Text>
        <Text style={todayStyles.date}>
          {now.toLocaleDateString(undefined, {
            weekday: "short",
            month: "short",
            day: "numeric",
          })}
        </Text>
      </View>
      {capacity}
      <Text style={styles.label}>{windowLabels[window]}</Text>
      {readPlans && enabled && !value && !failed ? (
        <Copy>Loading plans…</Copy>
      ) : null}
      {failed ? (
        <View style={styles.card}>
          <Text accessibilityLiveRegion="polite" style={styles.copy}>
            Plans could not be loaded.
          </Text>
          <Action label="Retry" onPress={() => setAttempt((n) => n + 1)} />
        </View>
      ) : null}
      {hero ? (
        <TodayPlanHero
          group={hero}
          day={clock.day}
          art={landscapes[window]}
          openPlan={openPlan}
          openPlans={openPlans}
        />
      ) : null}
      {hero ? summary : null}
      {state.calendarDay !== clock.day ? (
        <Section title="My practices">
          <Copy>
            Updating your day. Your practices remain available to manage.
          </Copy>
          <Action
            label="Manage my practices"
            onPress={() => navigate("practices")}
          />
        </Section>
      ) : paused || (state.activeIds.length > 0 && !cue) ? (
        <View style={styles.card}>
          <Section title="My practices">
            <Copy>
              {paused
                ? "Suggestions are paused. Your practices and plans are still available."
                : "Your practices are available to manage whenever you choose."}
            </Copy>
            <Action
              label="Manage my practices"
              onPress={() => navigate("practices")}
            />
          </Section>
        </View>
      ) : cue ? (
        hero ? (
          <View style={todayStyles.compactCue}>
            <Text accessibilityRole="header" style={styles.sectionTitle}>
              My practices
            </Text>
            <Text style={styles.copy}>{cue.text}</Text>
            <Action
              label="Open my practices"
              onPress={() => navigate("practices")}
            />
          </View>
        ) : (
          <View style={styles.card}>
            <Section title={cue.practice.label}>
              <Text style={styles.cue}>{cue.text}</Text>
              <Action
                primary
                label="My practices"
                onPress={() => navigate("practices")}
              />
            </Section>
            <Image
              source={landscapes[window]}
              contentFit="cover"
              accessible={false}
              importantForAccessibility="no"
              style={styles.landscape}
            />
          </View>
        )
      ) : (
        <View style={styles.card}>
          <Section title="Choose a practice">
            <Copy>
              Pick one action to remember during your day. You can also use
              Plans and Notes without choosing one.
            </Copy>
            <Action
              primary
              label="Find a practice"
              onPress={() => navigate("discover")}
            />
            <Action
              label="Browse all practices"
              onPress={() => navigate("catalog")}
            />
            <Action
              label="My practices"
              onPress={() => navigate("practices")}
            />
          </Section>
        </View>
      )}
      {!hero ? summary : null}
      {openJournal ? (
        <Action
          label="Today’s journal"
          onPress={() => openJournal(clock.day)}
        />
      ) : null}
      <Action label="Review my week" onPress={() => navigate("review")} />
      {readNotes && openNote ? (
        <TodayNotes
          enabled={enabled}
          paused={safety.contactPaused || safety.fullPaused}
          refreshKey={refreshKey}
          readNotes={readNotes}
          openNote={openNote}
        />
      ) : null}
      <Section title="Your day">
        <Copy>
          {dayTypeFor(now, state.dayChoice) === "office"
            ? "Office day"
            : "Home day"}
        </Copy>
        {remainingWindows(now, state.dayChoice).length > 0 ? (
          <Copy>
            Later windows:{" "}
            {remainingWindows(now, state.dayChoice)
              .map((item) => windowLabels[item.name])
              .join(", ")}
          </Copy>
        ) : null}
        <Action label="Change today’s day" onPress={() => navigate("day")} />
        {!capacityServices || !capacityMakeId ? (
          <Action label="Pause reminders" onPress={() => navigate("pause")} />
        ) : null}
      </Section>
    </ScrollView>
  );
  return capacityServices && capacityMakeId ? (
    <TodayCapacity
      key={clock.day}
      day={clock.day}
      enabled={enabled}
      refreshKey={refreshKey}
      services={capacityServices}
      makeId={capacityMakeId}
      plansPresent={
        !!projection &&
        (projection.dayTotal > 0 ||
          projection.earlierPromises.length > 0 ||
          projection.catchUpPending)
      }
      pause={() => navigate("pause")}
      renderContent={content}
    />
  ) : (
    content(null)
  );
}

const todayStyles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.canvas },
  content: {
    padding: spacing.lg,
    paddingBottom: spacing.xl,
    gap: spacing.base,
  },
  titleRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    flexWrap: "wrap",
    gap: spacing.sm,
  },
  date: { color: colors.muted, fontFamily: fonts.strong, fontSize: 16 },
  compactCue: {
    gap: spacing.md,
    padding: spacing.base,
    backgroundColor: colors.mint,
    borderRadius: 16,
  },
});

export function PauseScreen({ state, dispatch, back }: M1ScreenProps) {
  const now = useNow();
  const safety = safetyFor(state, now);
  const { busy, error, write } = useWrite(dispatch);
  const [scope, setScope] = useState<PauseScope | null>(null);
  async function pause(scope: PauseScope) {
    if (await write({ type: "setPause", scope, endsAt: null })) setScope(null);
  }
  if (state.calendarDay !== localClock(now).day) {
    return (
      <Page title="Pause reminders">
        <Copy>Updating your day. Please try again shortly.</Copy>
        <Action label="Back" onPress={back} />
      </Page>
    );
  }
  return (
    <Page title="Pause reminders">
      <Copy>
        Choose a pause. Your records and plans stay available. You can leave at
        any time.
      </Copy>
      {(["contact", "full"] as const).map((item) => {
        const active =
          item === "contact" ? safety.contactPaused : safety.fullPaused;
        const title =
          item === "contact"
            ? "Pause contact suggestions"
            : "Pause all suggestions";
        return (
          <Section key={item} title={title}>
            {active ? (
              <Action
                label={
                  item === "contact" ? "End contact pause" : "End full pause"
                }
                disabled={busy}
                onPress={() => void write({ type: "endPause", scope: item })}
              />
            ) : scope === item ? (
              <>
                <Action
                  label="Pause until I resume"
                  disabled={busy}
                  onPress={() => void pause(item)}
                />
                <Action label="Cancel" onPress={() => setScope(null)} />
              </>
            ) : (
              <Action label={title} onPress={() => setScope(item)} />
            )}
          </Section>
        );
      })}
      <Action label="Done" onPress={back} />
      <ErrorText error={error} />
    </Page>
  );
}

export function DayScreen({ state, dispatch, back }: M1ScreenProps) {
  const now = useNow();
  const clock = localClock(now);
  const { busy, error, write } = useWrite(dispatch);
  const current = state.dayChoice?.day === clock.day ? state.dayChoice : null;
  const windowNames = {
    morning: "Morning",
    lunch: "Lunch",
    afterWork: "After work",
    evening: "Evening",
  };
  function describeWindows(dayType: "office" | "home") {
    return windowsForDay(now, { day: clock.day, dayType, rest: false })
      .map((window) => {
        const hour = Math.floor(window.start / 60);
        const minute = String(window.start % 60).padStart(2, "0");
        return `${windowNames[window.name]} ${hour % 12 || 12}:${minute} ${hour < 12 ? "am" : "pm"}`;
      })
      .join(" · ");
  }
  async function setDay(dayType: "office" | "home" | null, rest: boolean) {
    if (await write({ type: "setDayChoice", day: clock.day, dayType, rest }))
      back();
  }
  if (state.calendarDay !== clock.day) {
    return (
      <Page title="Change today’s day">
        <Copy>Updating your day. Please try again shortly.</Copy>
        <Action label="Back" onPress={back} />
      </Page>
    );
  }
  return (
    <Page title="Change today’s day">
      <Copy>
        This applies to today only. Existing plans and deadlines stay the same.
      </Copy>
      <Section title="Day windows">
        <Copy>Office day: {describeWindows("office")}</Copy>
        <Copy>Home day: {describeWindows("home")}</Copy>
      </Section>
      <Action
        label="Office day"
        selected={current?.dayType === "office"}
        disabled={busy}
        onPress={() => void setDay("office", current?.rest ?? false)}
      />
      <Action
        label="Home day"
        selected={current?.dayType === "home"}
        disabled={busy}
        onPress={() => void setDay("home", current?.rest ?? false)}
      />
      <Action
        label="Rest today"
        selected={current?.rest ?? false}
        disabled={busy}
        onPress={() => void setDay(current?.dayType ?? null, true)}
      />
      {current?.rest && (
        <Action
          label="End rest for today"
          disabled={busy}
          onPress={() => void setDay(current.dayType, false)}
        />
      )}
      <Action
        label="Use usual day"
        disabled={busy}
        onPress={() => void setDay(null, current?.rest ?? false)}
      />
      <Action label="Cancel" onPress={back} />
      <ErrorText error={error} />
    </Page>
  );
}
