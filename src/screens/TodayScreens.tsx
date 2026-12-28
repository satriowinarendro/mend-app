import React, { useState } from "react";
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
import { View, Text } from "react-native";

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
        label="Restore backup"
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

export function TodayScreen({ state, navigate }: M1ScreenProps) {
  const now = useNow();
  const safety = safetyFor(state, now);
  const cue = todayCue(state, now);
  const paused = safety.contactPaused || safety.fullPaused || safety.rest;
  const clock = localClock(now);
  const window =
    windowAt(clock.minute, windowsForDay(now, state.dayChoice)) ?? "morning";
  const windowLabels = {
    morning: "Morning",
    lunch: "Lunch",
    afterWork: "After work",
    evening: "Evening",
  };
  return (
    <Page title="Today">
      <Text style={styles.label}>{windowLabels[window]}</Text>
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
      <Section title="Your day">
        <Copy>
          {dayTypeFor(now, state.dayChoice) === "office"
            ? "Office day"
            : "Home day"}
        </Copy>
        {remainingWindows(now, state.dayChoice).length > 0 && (
          <Copy>
            Later windows:{" "}
            {remainingWindows(now, state.dayChoice)
              .map((item) => windowLabels[item.name])
              .join(", ")}
          </Copy>
        )}
        <Action label="Change today’s day" onPress={() => navigate("day")} />
        <Action label="Pause reminders" onPress={() => navigate("pause")} />
      </Section>
    </Page>
  );
}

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
