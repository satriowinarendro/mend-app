import React, { useEffect, useRef, useState } from "react";
import {
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { FormTextInput as TextInput } from "../../components/layout";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  ActionButton,
  Body,
  Card,
  Heading,
  Screen,
  TextAction,
} from "../../components/ui";
import { addPlanDays } from "../../features/plans/rules";
import type { PlanOutcome } from "../../features/plans/types";
import {
  canBrowsePractice,
  getPractice,
  type Safety,
} from "../../features/practices/catalog";
import {
  IMPRESSION_OPTIONS,
  IMPRESSION_QUESTIONS,
  type ImpressionKey,
  type ReviewAssessmentDraft,
  type ReviewHistoryPage,
  type ReviewPractice,
  type ReviewRange,
  type ReviewWeek,
} from "../../features/review/types";
import { colors, fonts, radius, spacing } from "../../theme";
import { formatDay } from "../plans/planPresentation";
import {
  answerGroups,
  reviewDays,
  weekLabel,
  weekRange,
} from "./reviewPresentation";

type ReadWeek = (endDay: string, practiceId: string) => Promise<ReviewWeek>;
type ReadPractices = () => Promise<ReviewPractice[]>;
type ReadHistory = (
  practiceId: string,
  beforeEndDay?: string,
) => Promise<ReviewHistoryPage>;

export function ReviewRow({
  title,
  detail,
  onPress,
  selected,
}: {
  title: string;
  detail?: string;
  onPress: () => void;
  selected?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={detail ? title + ", " + detail : title}
      accessibilityState={{ selected: !!selected }}
      onPress={onPress}
      style={({ pressed }) => [
        styles.row,
        selected && styles.selected,
        pressed && styles.pressed,
      ]}
    >
      <View style={styles.rowText}>
        <Text style={styles.rowTitle}>{title}</Text>
        {detail ? <Text style={styles.detail}>{detail}</Text> : null}
      </View>
      <Text accessible={false} style={styles.arrow}>
        ›
      </Text>
    </Pressable>
  );
}

function ReviewBack({
  close,
  disabled,
}: {
  close: () => void;
  disabled?: boolean;
}) {
  return Platform.OS === "web" ? (
    <TextAction label="Back" disabled={disabled} onPress={close} />
  ) : null;
}

function ReviewSectionTitle({ children }: { children: React.ReactNode }) {
  return (
    <Text accessibilityRole="header" style={styles.sectionTitle}>
      {children}
    </Text>
  );
}

export function ReviewWeekScreen({
  today,
  initialEnd,
  initialPractice,
  activeIds,
  safety,
  refreshKey = 0,
  readWeek,
  readPractices,
  openDays,
  openPlan,
  openHistory,
  openImpression,
  openPractice,
  browse,
  openJournal,
  close,
}: {
  today: string;
  initialEnd?: string;
  initialPractice?: string;
  activeIds: string[];
  safety: Safety;
  refreshKey?: number;
  readWeek: ReadWeek;
  readPractices: ReadPractices;
  openDays: (range: ReviewRange, practiceId: string) => void;
  openPlan: (ref: string) => void;
  openHistory: () => void;
  openImpression: (range: ReviewRange, practiceId: string) => void;
  openPractice: (id: string) => void;
  browse: () => void;
  openJournal: () => void;
  close: () => void;
}) {
  const [end, setEnd] = useState(initialEnd ?? today);
  const insets = useSafeAreaInsets();
  const previousToday = useRef(today);
  useEffect(() => {
    const previous = previousToday.current;
    previousToday.current = today;
    if (previous !== today)
      setEnd((value) => (value === previous ? today : value));
  }, [today]);
  const [practiceId, setPracticeId] = useState(
    initialPractice ?? activeIds[0] ?? "",
  );
  const [practices, setPractices] = useState<ReviewPractice[] | null>(null);
  const [listError, setListError] = useState(false);
  const [selector, setSelector] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [loaded, setLoaded] = useState<{
    key: string;
    week: ReviewWeek;
  } | null>(null);
  const [failedKey, setFailedKey] = useState("");
  const key = end + "|" + practiceId;
  const range = weekRange(end);
  const week = loaded?.key === key && failedKey !== key ? loaded.week : null;
  useEffect(() => {
    let active = true;
    void readPractices().then(
      (items) => {
        if (!active) return;
        setPractices(items);
        setListError(false);
        setPracticeId((previous) => previous || items[0]?.id || "");
      },
      () => {
        if (active) setListError(true);
      },
    );
    return () => {
      active = false;
    };
  }, [readPractices, refreshKey, attempt]);
  useEffect(() => {
    if (!practiceId) return;
    let active = true;
    void readWeek(end, practiceId).then(
      (value) => {
        if (active) {
          setLoaded({ key, week: value });
          setFailedKey("");
        }
      },
      () => {
        if (active) setFailedKey(key);
      },
    );
    return () => {
      active = false;
    };
  }, [readWeek, end, practiceId, key, refreshKey, attempt]);
  const selected = practices?.find((item) => item.id === practiceId);
  const currentPractice = getPractice(practiceId);
  const answers = week?.answers ?? [];
  const groups = answerGroups(answers);
  const answeredDays = new Set(answers.map((answer) => answer.day)).size;
  const canChooseNext = end < today;
  const canChooseEarlier = end > "1900-01-07";
  function move(amount: number) {
    if (amount < 0 && end <= "1900-01-14") {
      setEnd("1900-01-07");
      return;
    }
    const next = addPlanDays(end, amount);
    setEnd(next > today ? today : next < "1900-01-07" ? "1900-01-07" : next);
    setSelector(false);
  }
  return (
    <Screen>
      <View style={styles.header}>
        <Heading>My week</Heading>
        <TextAction label="History" onPress={openHistory} />
      </View>
      <View style={styles.range}>
        <WeekArrow
          label="Earlier week"
          direction="earlier"
          disabled={!canChooseEarlier}
          onPress={() => move(-7)}
        />
        <Text style={styles.rangeLabel}>{weekLabel(range)}</Text>
        <WeekArrow
          label="Later week"
          direction="later"
          disabled={!canChooseNext}
          onPress={() => move(7)}
        />
      </View>
      {!practices && !listError ? <Body>Loading practices…</Body> : null}
      {listError ? (
        <Card>
          <Body>Practices could not be loaded.</Body>
          <TextAction label="Retry" onPress={() => setAttempt((n) => n + 1)} />
        </Card>
      ) : null}
      {practices && practices.length === 0 && !practiceId ? (
        <>
          <Body>
            Your practice check-ins and linked plans will appear here when you
            choose to record one.
          </Body>
          <ActionButton label="Open journal" onPress={openJournal} />
        </>
      ) : null}
      {practiceId ? (
        <>
          <ReviewRow
            title="Practice"
            detail={selected?.label ?? "Selected practice"}
            onPress={() => setSelector((value) => !value)}
          />
          {selector ? (
            <Modal
              statusBarTranslucent
              navigationBarTranslucent
              visible
              transparent
              animationType="slide"
              onRequestClose={() => setSelector(false)}
            >
              <View style={[styles.backdrop, { paddingTop: insets.top }]}>
                <View
                  accessibilityViewIsModal
                  style={[
                    styles.sheet,
                    {
                      paddingBottom: Math.max(insets.bottom, spacing.base),
                      paddingLeft: insets.left,
                      paddingRight: insets.right,
                    },
                  ]}
                >
                  <ScrollView
                    contentInsetAdjustmentBehavior="never"
                    contentContainerStyle={styles.sheetContent}
                  >
                    <Heading>Practice</Heading>
                    {(practices ?? []).map((item) => (
                      <ReviewRow
                        key={item.id}
                        title={item.label}
                        selected={item.id === practiceId}
                        onPress={() => {
                          setPracticeId(item.id);
                          setSelector(false);
                        }}
                      />
                    ))}
                    <TextAction
                      label="Close practice list"
                      onPress={() => setSelector(false)}
                    />
                  </ScrollView>
                </View>
              </View>
            </Modal>
          ) : null}
          {!week && failedKey !== key ? <Body>Loading this week…</Body> : null}
          {failedKey === key ? (
            <Card>
              <Body>This week could not be loaded.</Body>
              <TextAction
                label="Retry"
                onPress={() => setAttempt((n) => n + 1)}
              />
            </Card>
          ) : null}
          {week ? (
            <>
              <Card>
                <Text style={styles.eyebrow}>From my journal</Text>
                <ReviewSectionTitle>
                  {answeredDays
                    ? answeredDays +
                      (answeredDays === 1
                        ? " day with an answer"
                        : " days with answers")
                    : "No answers this week"}
                </ReviewSectionTitle>
                {groups.map((group) => (
                  <View key={group.id} style={styles.group}>
                    <Text style={styles.rowTitle}>{group.question}</Text>
                    {group.options
                      .filter((option) => option.key !== "no_occasion")
                      .map((option) => (
                        <View
                          key={JSON.stringify([option.key, option.label])}
                          style={styles.countRow}
                        >
                          <Text style={styles.detail}>{option.label}</Text>
                          <Text style={styles.count}>
                            {option.count} {option.count === 1 ? "day" : "days"}
                          </Text>
                        </View>
                      ))}
                    {group.options
                      .filter((option) => option.key === "no_occasion")
                      .map((option) => (
                        <Body key={option.key}>
                          {option.label} · {option.count}{" "}
                          {option.count === 1 ? "day" : "days"}
                        </Body>
                      ))}
                  </View>
                ))}
                <Body>
                  {7 - answeredDays}{" "}
                  {7 - answeredDays === 1 ? "day has" : "days have"} no answer.
                </Body>
                <TextAction
                  label="See all 7 days"
                  onPress={() => openDays(range, practiceId)}
                />
              </Card>
              {week.plans.length ? (
                <>
                  <ReviewSectionTitle>Linked plans</ReviewSectionTitle>
                  {week.plans.map((plan) => (
                    <ReviewRow
                      key={plan.ref}
                      title={plan.title}
                      detail={
                        planOutcomeLabel(plan.outcome) +
                        " · " +
                        formatDay(plan.day)
                      }
                      onPress={() => openPlan(plan.ref)}
                    />
                  ))}
                </>
              ) : null}
              <View style={styles.header}>
                <ReviewSectionTitle>
                  How did this practice feel?
                </ReviewSectionTitle>
                <Text style={styles.detail}>Optional</Text>
              </View>
              <ReviewRow
                title={week.assessment?.answerLabel ?? "Add my impression"}
                detail="Your own reflection"
                onPress={() => openImpression(range, practiceId)}
              />
              {end === today &&
              activeIds[0] === practiceId &&
              currentPractice &&
              canBrowsePractice(currentPractice, safety) ? (
                <>
                  <ReviewSectionTitle>What next?</ReviewSectionTitle>
                  <ReviewRow title="Keep practicing this" onPress={close} />
                  <ReviewRow
                    title="View practice"
                    onPress={() => openPractice(practiceId)}
                  />
                  <ReviewRow
                    title="Try something different"
                    detail="Preview before you change"
                    onPress={browse}
                  />
                </>
              ) : null}
            </>
          ) : null}
        </>
      ) : null}
      <ReviewBack close={close} />
    </Screen>
  );
}

function WeekArrow({
  label,
  direction,
  disabled,
  onPress,
}: {
  label: string;
  direction: "earlier" | "later";
  disabled: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={[styles.arrowButton, disabled && styles.disabled]}
    >
      <Text accessible={false} style={styles.arrow}>
        {direction === "earlier" ? "‹" : "›"}
      </Text>
    </Pressable>
  );
}

function planOutcomeLabel(outcome: PlanOutcome | null): string {
  switch (outcome) {
    case "kept":
      return "Kept";
    case "changed":
      return "Changed";
    case "missed":
      return "Missed";
    case "cancelled":
      return "Cancelled";
    default:
      return "Open";
  }
}

export function ReviewDaysScreen({
  range,
  practiceId,
  refreshKey = 0,
  readWeek,
  openJournal,
  close,
}: {
  range: ReviewRange;
  practiceId: string;
  refreshKey?: number;
  readWeek: ReadWeek;
  openJournal: (day: string) => void;
  close: () => void;
}) {
  const [week, setWeek] = useState<ReviewWeek | null>(null);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    void readWeek(range.endDay, practiceId).then(
      (value) => {
        if (active) {
          setWeek(value);
          setError(false);
        }
      },
      () => {
        if (active) {
          setWeek(null);
          setError(true);
        }
      },
    );
    return () => {
      active = false;
    };
  }, [readWeek, range.endDay, practiceId, refreshKey, attempt]);
  return (
    <Screen>
      <Heading>Journal days</Heading>
      <Body>{weekLabel(range)}</Body>
      <Body>Tap a date to open its journal entry.</Body>
      {!week && !error ? <Body>Loading answers…</Body> : null}
      {error ? (
        <>
          <Body>Answers could not be loaded.</Body>
          <TextAction label="Retry" onPress={() => setAttempt((n) => n + 1)} />
        </>
      ) : null}
      {week
        ? reviewDays(range).map((day) => {
            const answer = week.answers.find((item) => item.day === day);
            return (
              <ReviewRow
                key={day}
                title={formatDay(day)}
                detail={
                  answer
                    ? answer.answerLabel +
                      (answer.archived ? " · Archived" : "")
                    : "No answer"
                }
                onPress={() => openJournal(day)}
              />
            );
          })
        : null}
      <Heading>How we count</Heading>
      <Body>
        Only dates with an explicit answer count. Editing an answer replaces the
        old one.
      </Body>
      <ReviewBack close={close} />
    </Screen>
  );
}

export function ReviewHistoryScreen({
  today,
  initialPractice,
  refreshKey = 0,
  readPractices,
  readHistory,
  openPracticeHistory,
  openWeek,
  close,
}: {
  today: string;
  initialPractice?: string;
  refreshKey?: number;
  readPractices: ReadPractices;
  readHistory: ReadHistory;
  openPracticeHistory: (id: string) => void;
  openWeek: (range: ReviewRange, practiceId: string) => void;
  close: () => void;
}) {
  const [practices, setPractices] = useState<ReviewPractice[] | null>(null);
  const [query, setQuery] = useState("");
  const [page, setPage] = useState<ReviewHistoryPage | null>(null);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [moreBusy, setMoreBusy] = useState(false);
  const practiceName =
    practices?.find((item) => item.id === initialPractice)?.label ?? "Practice";
  const mounted = useRef(true);
  const pageCount = useRef(1);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  useEffect(() => {
    let active = true;
    void readPractices().then(
      (items) => {
        if (active) {
          setPractices(items);
          setError(false);
        }
      },
      () => {
        if (active) setError(true);
      },
    );
    return () => {
      active = false;
    };
  }, [readPractices, refreshKey, attempt]);
  useEffect(() => {
    if (!initialPractice) return;
    let active = true;
    async function reload() {
      let value = await readHistory(initialPractice!);
      for (
        let index = 1;
        index < pageCount.current && value.nextBefore;
        index++
      ) {
        const next = await readHistory(initialPractice!, value.nextBefore);
        value = {
          ranges: [...value.ranges, ...next.ranges],
          nextBefore: next.nextBefore,
        };
      }
      if (active) {
        setPage(value);
        setError(false);
      }
    }
    void reload().catch(() => {
      if (active) setError(true);
    });
    return () => {
      active = false;
    };
  }, [readHistory, initialPractice, refreshKey, attempt]);
  async function more() {
    if (!initialPractice || !page?.nextBefore || moreBusy) return;
    setMoreBusy(true);
    try {
      const next = await readHistory(initialPractice, page.nextBefore);
      if (mounted.current) {
        pageCount.current++;
        setPage((previous) =>
          previous
            ? {
                ranges: [...previous.ranges, ...next.ranges],
                nextBefore: next.nextBefore,
              }
            : next,
        );
      }
    } catch {
      if (mounted.current) setError(true);
    } finally {
      if (mounted.current) setMoreBusy(false);
    }
  }
  const filtered = (practices ?? []).filter((item) =>
    item.label.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()),
  );
  return (
    <Screen>
      <Heading>{initialPractice ? practiceName : "Practice history"}</Heading>
      <Body>
        {initialPractice
          ? "Weeks with records and your current week."
          : "Open a practice to revisit its weeks."}
      </Body>
      {!initialPractice ? (
        <>
          <TextInput
            accessibilityLabel="Search practice history"
            placeholder="Search practices"
            placeholderTextColor={colors.muted}
            value={query}
            onChangeText={setQuery}
            style={styles.input}
          />
          {filtered.map((item) => (
            <ReviewRow
              key={item.id}
              title={item.label}
              detail={`${item.active ? "Practicing now" : item.saved ? "Saved for later" : "Other history"} · ${item.recordedDays} recorded ${item.recordedDays === 1 ? "day" : "days"}`}
              onPress={() => openPracticeHistory(item.id)}
            />
          ))}
          {practices && !filtered.length ? (
            <Body>
              {query ? "No matching practices." : "No practices yet."}
            </Body>
          ) : null}
        </>
      ) : (
        <>
          {!page && !error ? <Body>Loading weeks…</Body> : null}
          {page
            ? [
                weekRange(today),
                ...page.ranges.filter((range) => range.endDay !== today),
              ].map((range) => (
                <ReviewRow
                  key={range.endDay}
                  title={weekLabel(range)}
                  onPress={() => openWeek(range, initialPractice)}
                />
              ))
            : null}
          {page?.nextBefore ? (
            <ActionButton
              label={moreBusy ? "Loading…" : "Earlier weeks"}
              disabled={moreBusy}
              onPress={() => void more()}
            />
          ) : null}
        </>
      )}
      {error ? (
        <>
          <Body>History could not be loaded.</Body>
          <TextAction label="Retry" onPress={() => setAttempt((n) => n + 1)} />
        </>
      ) : null}
      <ReviewBack close={close} />
    </Screen>
  );
}

export function ReviewImpressionScreen({
  range,
  practiceId,
  readWeek,
  save,
  remove,
  close,
}: {
  range: ReviewRange;
  practiceId: string;
  readWeek: ReadWeek;
  save: (draft: ReviewAssessmentDraft) => Promise<unknown>;
  remove: (
    assessment: NonNullable<ReviewWeek["assessment"]>,
  ) => Promise<unknown>;
  close: () => void;
}) {
  const [week, setWeek] = useState<ReviewWeek | null>(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const inFlight = useRef(false);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  useEffect(() => {
    let active = true;
    void readWeek(range.endDay, practiceId).then(
      (value) => {
        if (active) {
          setWeek(value);
          setError("");
        }
      },
      () => {
        if (active) {
          setWeek(null);
          setError("The impression could not be loaded.");
        }
      },
    );
    return () => {
      active = false;
    };
  }, [readWeek, range.endDay, practiceId, attempt]);
  const assessment = week?.assessment ?? null;
  const mode =
    assessment?.mode ??
    (week?.referenceAvailable ? "comparison" : "standalone");
  async function choose(answerKey: ImpressionKey) {
    if (!week || inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setError("");
    try {
      await save({
        ...range,
        practiceId,
        mode,
        answerKey,
        expectedRevision: assessment?.revision ?? null,
      });
      if (mounted.current) close();
    } catch {
      if (mounted.current)
        setError(
          "Your impression could not be saved. Reload to review the latest version.",
        );
    } finally {
      inFlight.current = false;
      if (mounted.current) setBusy(false);
    }
  }
  async function clear() {
    if (!assessment || inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setError("");
    try {
      await remove(assessment);
      if (mounted.current) close();
    } catch {
      if (mounted.current)
        setError(
          "Your impression could not be removed. Reload to review the latest version.",
        );
    } finally {
      inFlight.current = false;
      if (mounted.current) setBusy(false);
    }
  }
  return (
    <Screen>
      <Heading>My impression</Heading>
      <Body>{weekLabel(range)}</Body>
      {week ? (
        <>
          <Heading>
            {assessment?.question ?? IMPRESSION_QUESTIONS[mode]}
          </Heading>
          <Body>
            Optional. Your answer stays separate from journal and plan records.
          </Body>
          {IMPRESSION_OPTIONS[mode].map((option) => (
            <ReviewRow
              key={option.key}
              title={option.label}
              selected={assessment?.answerKey === option.key}
              onPress={() => {
                if (!busy) void choose(option.key);
              }}
            />
          ))}
          {assessment ? (
            confirm ? (
              <Card>
                <Body>Remove this impression?</Body>
                <ActionButton
                  label="Confirm removal"
                  disabled={busy}
                  onPress={() => void clear()}
                />
                <TextAction
                  label="Cancel removal"
                  onPress={() => setConfirm(false)}
                />
              </Card>
            ) : (
              <TextAction
                label="Clear impression"
                disabled={busy}
                onPress={() => setConfirm(true)}
              />
            )
          ) : null}
        </>
      ) : !error ? (
        <Body>Loading impression…</Body>
      ) : null}
      {error ? (
        <>
          <Body accessibilityLiveRegion="polite">{error}</Body>
          <TextAction
            label={week ? "Reload impression" : "Retry"}
            onPress={() => {
              setWeek(null);
              setError("");
              setConfirm(false);
              setAttempt((n) => n + 1);
            }}
          />
        </>
      ) : null}
      <ReviewBack close={close} disabled={busy} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    flexWrap: "wrap",
    gap: spacing.sm,
  },
  range: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  rangeLabel: {
    color: colors.text,
    fontFamily: fonts.strong,
    fontSize: 16,
    flex: 1,
    minWidth: 0,
    textAlign: "center",
  },
  sectionTitle: {
    color: colors.text,
    fontFamily: fonts.heading,
    fontSize: 22,
    lineHeight: 30,
    flexShrink: 1,
  },
  arrowButton: {
    minHeight: 48,
    minWidth: 48,
    alignItems: "center",
    justifyContent: "center",
  },
  disabled: { opacity: 0.35 },
  backdrop: {
    flex: 1,
    justifyContent: "flex-end",
    backgroundColor: "rgba(23,60,56,0.35)",
  },
  sheet: {
    maxHeight: "90%",
    backgroundColor: colors.canvas,
    borderTopLeftRadius: radius.card,
    borderTopRightRadius: radius.card,
  },
  sheetContent: { padding: spacing.base, gap: spacing.sm },
  row: {
    minHeight: 56,
    padding: spacing.base,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.control,
    backgroundColor: colors.surface,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
  },
  selected: { backgroundColor: colors.mint, borderColor: colors.action },
  pressed: { opacity: 0.72 },
  rowText: { flex: 1, gap: spacing.xs },
  rowTitle: { fontFamily: fonts.strong, fontSize: 16, color: colors.text },
  detail: {
    fontFamily: fonts.body,
    fontSize: 16,
    color: colors.muted,
    flexShrink: 1,
  },
  arrow: { color: colors.action, fontSize: 22 },
  eyebrow: { fontFamily: fonts.strong, fontSize: 14, color: colors.action },
  group: { gap: spacing.sm },
  countRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    gap: spacing.sm,
  },
  count: { fontFamily: fonts.strong, color: colors.text, fontSize: 16 },
  input: {
    minHeight: 48,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.control,
    backgroundColor: colors.surface,
    color: colors.text,
    fontFamily: fonts.body,
    fontSize: 16,
    paddingHorizontal: spacing.base,
  },
});
