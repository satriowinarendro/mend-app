// Browser-only navigation adapter. Real route state is covered by host Router tests.
import { createContext, useContext } from "react";

const RouterContext = createContext(null);
export const RouterProvider = RouterContext.Provider;

export function useRouter() {
  const router = useContext(RouterContext);
  if (!router) throw new Error("Browser router is required");
  return router;
}
