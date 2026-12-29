import React, { createContext, useContext } from "react";

// Browser-only state for components that read the protected app context.
const Context = createContext(null);
export function BrowserM1Provider({ state, children }) {
  return React.createElement(Context.Provider, { value: state }, children);
}
export function useM1() {
  return { state: useContext(Context) };
}
