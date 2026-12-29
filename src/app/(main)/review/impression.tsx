import React, { useCallback, useRef } from "react";
import { Stack, useLocalSearchParams } from "expo-router";
import * as Crypto from "expo-crypto";
import { localClock } from "../../../features/today/rules";
import type {
  ReviewAssessment,
  ReviewAssessmentDraft,
} from "../../../features/review/types";
import { useNow } from "../../../screens/M1Shared";
import { ReviewImpressionScreen } from "../../../screens/review/ReviewScreens";
import { weekRange } from "../../../screens/review/reviewPresentation";
import {
  reviewEnd,
  reviewPractice,
  useReviewRoute,
} from "../../../screens/review/useReviewRoute";
import {
  readWeekReview,
  removeWeekAssessment,
  saveWeekAssessment,
} from "../../../storage/reviewRepository";
import { Body, Screen, TextAction } from "../../../components/ui";

export default function ReviewImpressionRoute() {
  const { end, practice } = useLocalSearchParams<{
    end?: string;
    practice?: string;
  }>();
  const { close } = useReviewRoute();
  const pending = useRef(new Map<string, string>());
  const command = useCallback(
    async (payload: unknown, run: (id: string) => Promise<void>) => {
      const key = JSON.stringify(payload);
      const id = pending.current.get(key) ?? Crypto.randomUUID();
      pending.current.set(key, id);
      await run(id);
      pending.current.delete(key);
    },
    [],
  );
  const save = useCallback(
    (draft: ReviewAssessmentDraft) =>
      command(["save", draft], (id) => saveWeekAssessment(draft, id)),
    [command],
  );
  const remove = useCallback(
    (item: ReviewAssessment) =>
      command(["remove", item], (id) =>
        removeWeekAssessment(
          item.startDay,
          item.endDay,
          item.practiceId,
          item.revision,
          id,
        ),
      ),
    [command],
  );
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
      <Stack.Screen options={{ title: "My impression" }} />
      <ReviewImpressionScreen
        range={weekRange(day)}
        practiceId={id}
        readWeek={readWeekReview}
        save={save}
        remove={remove}
        close={close}
      />
    </>
  );
}
