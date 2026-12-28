import React from "react";
import { Redirect } from "expo-router";
import FoundationCheck from "../diagnostics/FoundationCheck";

// Explicit development-only entry point for the synthetic M0 checks.
export default function DiagnosticsRoute() {
  if (!__DEV__ || process.env.EXPO_PUBLIC_MEND_DIAGNOSTICS !== "1")
    return <Redirect href="/" />;
  return <FoundationCheck />;
}
