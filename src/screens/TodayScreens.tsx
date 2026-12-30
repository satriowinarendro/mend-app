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
import { localClock, todayCue, windowAt } from "../features/today/rules";
import { View, Text, ScrollView, StyleSheet } from "react-native";
import { colors, fonts, radius, spacing } from "../theme";
import {
  TodayCheckInAction,
  TodayQuietAction,
  TodayReflect,
} from "./today/TodayActions";
import type { TodayPlans } from "../features/plans/types";
import { projectTodayPlans } from "../features/plans/projection";
import { TodayPlanHero, TodayPlanSummary } from "./plans/TodayPlans";
import { TodayNotes } from "./notes/TodayNotes";
import type { NotePreview } from "../features/notes/types";
import { TodayCapacity } from "./capacity/TodayCapacity";
import type { CapacityServices } from "./capacity/capacityServices";
import {
  CapacityReminderAction,
  DailyCheckInAction,
} from "./settings/DailyCheckInControls";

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
  openQuickCheckIn?: (day: string) => void;
  openCapacityReminders?: () => void;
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
  openQuickCheckIn,
  openCapacityReminders,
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
  const window = windowAt(clock.minute) ?? "morning";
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
  const projectedPlans = value
    ? projectTodayPlans(value, clock.day, now)
    : null;
  // An Anytime group remains available in the summary while the practice
  // retains the hero when there is no timed plan.
  const projection =
    cue && projectedPlans?.hero?.time === null
      ? { ...projectedPlans, hero: null, laterPreview: projectedPlans.hero }
      : projectedPlans;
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
  const reminderAction = openCapacityReminders ? (
    <CapacityReminderAction
      open={openCapacityReminders}
      refreshKey={refreshKey}
      today
    />
  ) : null;
  const practiceActions = (
    <View style={todayStyles.practiceLinks}>
      <TodayQuietAction
        label="My practices"
        onPress={() => navigate("practices")}
      />
      {openQuickCheckIn ? (
        <DailyCheckInAction refreshKey={refreshKey} today />
      ) : null}
    </View>
  );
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
        <View style={todayStyles.practiceCard}>
          <Text accessibilityRole="header" style={todayStyles.practiceName}>
            {cue.practice.label}
          </Text>
          <Text style={hero ? todayStyles.compactCue : styles.cue}>
            {cue.text}
          </Text>
          {openQuickCheckIn ? (
            <TodayCheckInAction
              primary={!hero}
              onPress={() => openQuickCheckIn(clock.day)}
            />
          ) : (
            <Action
              primary={!hero}
              label="My practices"
              onPress={() => navigate("practices")}
            />
          )}
          {openQuickCheckIn ? practiceActions : null}
          {!hero ? (
            <Image
              source={landscapes[window]}
              contentFit="cover"
              contentPosition="bottom"
              accessible={false}
              importantForAccessibility="no"
              style={todayStyles.landscapeBand}
            />
          ) : null}
        </View>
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
      {summary}
      <TodayReflect
        openJournal={openJournal ? () => openJournal(clock.day) : undefined}
        openWeek={() => navigate("review")}
      />
      {readNotes && openNote ? (
        <TodayNotes
          enabled={enabled}
          paused={safety.contactPaused || safety.fullPaused}
          refreshKey={refreshKey}
          readNotes={readNotes}
          openNote={openNote}
        />
      ) : null}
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
      reminderAction={reminderAction}
      renderContent={content}
    />
  ) : (
    content(
      <View>
        <Action label="Pause reminders" onPress={() => navigate("pause")} />
        {reminderAction}
      </View>,
    )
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
  practiceCard: {
    gap: spacing.md,
    padding: spacing.base,
    backgroundColor: colors.mint,
    borderRadius: radius.card,
    borderCurve: "continuous",
  },
  practiceName: {
    color: colors.action,
    fontFamily: fonts.strong,
    fontSize: 16,
  },
  compactCue: {
    color: colors.text,
    fontFamily: fonts.heading,
    fontSize: 22,
    lineHeight: 30,
  },
  practiceLinks: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    flexWrap: "wrap",
    columnGap: spacing.md,
  },
  landscapeBand: {
    width: "100%",
    height: 64,
    borderRadius: radius.control,
    borderCurve: "continuous",
  },
});

export function PauseScreen({ state, dispatch, back }: M1ScreenProps) {
  const now = useNow();
  const safety = safetyFor(state, now);
  const { busy, error, write } = useWrite(dispatch);
  const [scope, setScope] = useState<PauseScope | null>(null);
  const clock = localClock(now);
  const current = state.dayChoice?.day === clock.day ? state.dayChoice : null;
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
      <Section title="Rest today">
        <Copy>
          Pause suggestions for the rest of today. Your plans and records stay
          available. Private reminders can still appear.
        </Copy>
        <Action
          label={safety.rest ? "End rest for today" : "Rest today"}
          disabled={busy || scope !== null}
          onPress={() =>
            void write({
              type: "setDayChoice",
              day: clock.day,
              dayType: current?.dayType ?? null,
              rest: !safety.rest,
            })
          }
        />
      </Section>
      <Action label="Done" onPress={back} />
      <ErrorText error={error} />
    </Page>
  );
}

// Existing /day links open the same controls as /pause.
export const DayScreen = PauseScreen;
