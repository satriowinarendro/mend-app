import { useCallback, useMemo } from "react";
import { useRouter } from "expo-router";

export type M1Route =
  | "today"
  | "practices"
  | "discover"
  | "situations"
  | "suggestions"
  | "catalog"
  | "detail"
  | "pause"
  | "day"
  | "review"
  | "history"
  | "restore"
  | "finishSetup";
export type M1Params = {
  id?: string;
  slot?: number;
  returnTo?: "finish-setup";
};

export function useM1Navigation(setupComplete: boolean) {
  const router = useRouter();
  const navigate = useCallback(
    (route: M1Route, params?: M1Params) => {
      if (route === "finishSetup") {
        router.dismissTo("/finish-setup");
        return;
      }
      if (route === "restore") {
        router.push("/restore");
        return;
      }
      if (route === "today") {
        if (setupComplete) router.navigate("/today");
        return;
      }
      if (!setupComplete && route === "discover") {
        router.push("/setup/discover");
        return;
      }
      if (!setupComplete && route === "situations") {
        router.push("/setup/situations");
        return;
      }
      if (!setupComplete && route === "suggestions") {
        router.push("/setup/suggestions");
        return;
      }
      if (route === "review" || route === "history") {
        if (setupComplete) {
          if (route === "review") router.push("/review");
          else
            router.push({
              pathname: "/review/history",
              params: params?.id ? { practice: params.id } : {},
            });
        }
        return;
      }
      const screenParams = {
        screen: route,
        ...(params?.id ? { id: params.id } : {}),
        ...(params?.returnTo ? { returnTo: params.returnTo } : {}),
        ...(params?.slot !== undefined ? { slot: String(params.slot) } : {}),
      };
      if (setupComplete)
        router.push({ pathname: "/[screen]", params: screenParams });
      else if (["catalog", "detail"].includes(route)) {
        router.push({ pathname: "/setup/[screen]", params: screenParams });
      }
    },
    [router, setupComplete],
  );
  const back = useCallback(() => {
    if (router.canGoBack()) router.back();
    else if (setupComplete) router.replace("/today");
    else router.replace("/setup/discover");
  }, [router, setupComplete]);
  return useMemo(() => ({ navigate, back }), [navigate, back]);
}
