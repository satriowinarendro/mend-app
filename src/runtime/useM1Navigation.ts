import { useCallback, useMemo } from "react";
import { useRouter } from "expo-router";

export type M1Route =
  | "today"
  | "practices"
  | "discover"
  | "catalog"
  | "detail"
  | "pause"
  | "day"
  | "review"
  | "history"
  | "restore";
export type M1Params = {
  id?: string;
  slot?: number;
};

export function useM1Navigation(setupComplete: boolean) {
  const router = useRouter();
  const navigate = useCallback(
    (route: M1Route, params?: M1Params) => {
      if (route === "restore") {
        router.push("/restore");
        return;
      }
      if (route === "today") {
        if (setupComplete) router.navigate("/today");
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
        ...(params?.slot !== undefined ? { slot: String(params.slot) } : {}),
      };
      if (setupComplete)
        router.push({ pathname: "/[screen]", params: screenParams });
      else if (["discover", "catalog", "detail", "restore"].includes(route)) {
        router.push({ pathname: "/setup/[screen]", params: screenParams });
      }
    },
    [router, setupComplete],
  );
  const back = useCallback(() => {
    if (router.canGoBack()) router.back();
    else if (setupComplete) router.replace("/today");
    else router.replace("/welcome");
  }, [router, setupComplete]);
  return useMemo(() => ({ navigate, back }), [navigate, back]);
}
