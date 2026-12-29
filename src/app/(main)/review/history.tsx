import React from "react";
import { Stack, useLocalSearchParams } from "expo-router";
import { localClock } from "../../../features/today/rules";
import { useNow } from "../../../screens/M1Shared";
import { ReviewHistoryScreen } from "../../../screens/review/ReviewScreens";
import {
  reviewPractice,
  useReviewRoute,
} from "../../../screens/review/useReviewRoute";
import {
  readReviewHistory,
  readReviewPractices,
} from "../../../storage/reviewRepository";

export default function ReviewHistoryRoute() {
  const { practice } = useLocalSearchParams<{ practice?: string }>();
  const { router, refreshKey, close } = useReviewRoute();
  const today = localClock(useNow()).day;
  return (
    <>
      <Stack.Screen options={{ title: "Practice history" }} />
      <ReviewHistoryScreen
        today={today}
        initialPractice={reviewPractice(practice)}
        refreshKey={refreshKey}
        readPractices={readReviewPractices}
        readHistory={readReviewHistory}
        openPracticeHistory={(id) =>
          router.push({ pathname: "/review/history", params: { practice: id } })
        }
        openWeek={(range, id) =>
          router.push({
            pathname: "/review",
            params: { end: range.endDay, practice: id },
          })
        }
        close={close}
      />
    </>
  );
}
