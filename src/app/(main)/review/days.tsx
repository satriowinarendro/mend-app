import React from "react";
import { Stack, useLocalSearchParams } from "expo-router";
import { localClock } from "../../../features/today/rules";
import { useNow } from "../../../screens/M1Shared";
import { ReviewDaysScreen } from "../../../screens/review/ReviewScreens";
import { weekRange } from "../../../screens/review/reviewPresentation";
import {
  reviewEnd,
  reviewPractice,
  useReviewRoute,
} from "../../../screens/review/useReviewRoute";
import { readWeekReview } from "../../../storage/reviewRepository";
import { Body, Screen, TextAction } from "../../../components/ui";

export default function ReviewDaysRoute() {
  const { end, practice } = useLocalSearchParams<{
    end?: string;
    practice?: string;
  }>();
  const { router, refreshKey, close } = useReviewRoute();
  const day = reviewEnd(end, localClock(useNow()).day);
  const id = reviewPractice(practice);
  if (!day || !id)
    return (
      <Screen>
        <Body>This week is unavailable.</Body>
        <TextAction label="Back" onPress={close} />
      </Screen>
    );
  return (
    <>
      <Stack.Screen options={{ title: "Journal days" }} />
      <ReviewDaysScreen
        range={weekRange(day)}
        practiceId={id}
        refreshKey={refreshKey}
        readWeek={readWeekReview}
        openJournal={(date) =>
          router.push({ pathname: "/journal/[day]", params: { day: date } })
        }
        close={close}
      />
    </>
  );
}
