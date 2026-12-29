import React, { useCallback, useState } from "react";
import { useFocusEffect } from "expo-router";
import {
  ReviewWeekScreen,
  ReviewDaysScreen,
  ReviewHistoryScreen,
  ReviewImpressionScreen,
} from "../../src/screens/review/ReviewScreens";
import { weekRange } from "../../src/screens/review/reviewPresentation";
import { safetyForState } from "../../src/features/today/rules";

export function BrowserReview({
  screen,
  params,
  fixture,
  state,
  today,
  now,
  navigate,
  back,
}) {
  const [refreshKey, setRefreshKey] = useState(0);
  useFocusEffect(
    useCallback(() => {
      setRefreshKey((key) => key + 1);
    }, []),
  );
  const practices = useCallback(
    () => fixture.readPractices(state.activeIds),
    [fixture, state.activeIds],
  );
  const range = weekRange(params?.end ?? today);
  const id = params?.practice ?? state.activeIds[0] ?? "decisions.01";
  const openWeek = (week, practice) =>
    navigate("review", { end: week.endDay, practice });
  if (screen === "reviewDays")
    return (
      <ReviewDaysScreen
        range={range}
        practiceId={id}
        refreshKey={refreshKey}
        readWeek={fixture.readWeek}
        openJournal={(day) => navigate("journal", { day })}
        close={back}
      />
    );
  if (screen === "reviewHistory")
    return (
      <ReviewHistoryScreen
        today={today}
        initialPractice={params?.practice}
        refreshKey={refreshKey}
        readPractices={practices}
        readHistory={fixture.readHistory}
        openPracticeHistory={(practice) =>
          navigate("reviewHistory", { practice })
        }
        openWeek={openWeek}
        close={back}
      />
    );
  if (screen === "reviewImpression")
    return (
      <ReviewImpressionScreen
        range={range}
        practiceId={id}
        readWeek={fixture.readWeek}
        save={fixture.save}
        remove={fixture.remove}
        close={back}
      />
    );
  return (
    <ReviewWeekScreen
      today={today}
      initialEnd={params?.end}
      initialPractice={params?.practice}
      activeIds={state.activeIds}
      safety={safetyForState(state, now)}
      refreshKey={refreshKey}
      readWeek={fixture.readWeek}
      readPractices={practices}
      openDays={(week, practice) =>
        navigate("reviewDays", { end: week.endDay, practice })
      }
      openPlan={(ref) => navigate("planDetail", { ref })}
      openHistory={() => navigate("reviewHistory")}
      openImpression={(week, practice) =>
        navigate("reviewImpression", { end: week.endDay, practice })
      }
      openPractice={(practice) => navigate("detail", { id: practice })}
      browse={() => navigate("catalog")}
      openJournal={() => navigate("journal", { day: today })}
      close={back}
    />
  );
}
