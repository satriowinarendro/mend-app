import { useCallback, useRef, useState } from "react";
import { useFocusEffect, useRouter } from "expo-router";
import { isCalendarDay } from "../../features/today/rules";

export function reviewEnd(value: unknown, today: string): string | null {
  return typeof value === "string" &&
    isCalendarDay(value) &&
    value >= "1900-01-07" &&
    value <= today
    ? value
    : null;
}

export function reviewPractice(value: unknown): string | undefined {
  return typeof value === "string" && value.length > 0 && value.length <= 200
    ? value
    : undefined;
}

export function useReviewRoute() {
  const router = useRouter();
  const focused = useRef(false);
  const [refreshKey, setRefreshKey] = useState(0);
  useFocusEffect(
    useCallback(() => {
      focused.current = true;
      setRefreshKey((value) => value + 1);
      return () => {
        focused.current = false;
      };
    }, []),
  );
  const close = useCallback(() => {
    if (!focused.current) return;
    if (router.canGoBack()) router.back();
    else router.replace("/today");
  }, [router]);
  return { router, refreshKey, close };
}
