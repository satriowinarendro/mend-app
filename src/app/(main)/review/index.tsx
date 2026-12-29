import React from "react";
import { Stack, useLocalSearchParams } from "expo-router";
import { localClock, safetyForState } from "../../../features/today/rules";
import { useM1 } from "../../../runtime/M1Provider";
import { useNow } from "../../../screens/M1Shared";
import { ReviewWeekScreen } from "../../../screens/review/ReviewScreens";
import {
  reviewEnd,
  reviewPractice,
  useReviewRoute,
} from "../../../screens/review/useReviewRoute";
import {
  readReviewPractices,
  readWeekReview,
} from "../../../storage/reviewRepository";

export default function ReviewRoute() {
  const { end, practice } = useLocalSearchParams<{
    end?: string;
    practice?: string;
  }>();
  const { router, refreshKey, close } = useReviewRoute();
  const { state } = useM1();
  const now = useNow();
  const today = localClock(now).day;
  const initialEnd = reviewEnd(end, today) ?? undefined;
  const initialPractice = reviewPractice(practice);
  return (
    <>
      <Stack.Screen options={{ title: "My week" }} />
      <ReviewWeekScreen
        today={today}
        initialEnd={initialEnd}
        initialPractice={initialPractice}
        activeIds={state.activeIds}
        safety={safetyForState(state, now)}
        refreshKey={refreshKey}
        readWeek={readWeekReview}
        readPractices={readReviewPractices}
        openDays={(range, id) =>
          router.push({
            pathname: "/review/days",
            params: { end: range.endDay, practice: id },
          })
        }
        openPlan={(ref) =>
          router.push({ pathname: "/plan/[ref]", params: { ref } })
        }
        openHistory={() => router.push("/review/history")}
        openImpression={(range, id) =>
          router.push({
            pathname: "/review/impression",
            params: { end: range.endDay, practice: id },
          })
        }
        openPractice={(id) =>
          router.push({
            pathname: "/[screen]",
            params: { screen: "detail", id },
          })
        }
        browse={() =>
          router.push({ pathname: "/[screen]", params: { screen: "catalog" } })
        }
        openJournal={() =>
          router.push({ pathname: "/journal/[day]", params: { day: today } })
        }
        close={close}
      />
    </>
  );
}
