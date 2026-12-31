// Browser-only navigation adapter. Production routes have separate host tests.
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
} from "react";

const RouterContext = createContext(null);
const RouteContext = createContext({ focused: true, params: {}, index: 0 });
export const RouterProvider = RouterContext.Provider;

export function RouteProvider({ focused, params, index, guards, children }) {
  const parent = useContext(RouteContext);
  return React.createElement(
    RouteContext.Provider,
    {
      value: {
        focused: parent.focused && focused,
        params: params || {},
        index,
        guards,
      },
    },
    children,
  );
}

export function useRouter() {
  const router = useContext(RouterContext);
  if (!router) throw new Error("Browser router is required");
  return router;
}

export function useLocalSearchParams() {
  return useContext(RouteContext).params;
}

export function useIsFocused() {
  return useContext(RouteContext).focused;
}

export function useFocusEffect(effect) {
  const { focused } = useContext(RouteContext);
  useEffect(() => (focused ? effect() : undefined), [focused, effect]);
}

export function usePreventRemove(enabled, callback) {
  const { index, guards, focused } = useContext(RouteContext);
  useEffect(() => {
    if (!guards || !focused || !enabled) return;
    guards.set(index, (repeat) =>
      callback({ data: { action: { type: "GO_BACK" } }, repeat }),
    );
    return () => guards.delete(index);
  }, [enabled, focused, guards, index, callback]);
  return useCallback(() => guards?.delete(index), [guards, index]);
}

export const Stack = { Screen: () => null };
