import React from "react";
import { Redirect } from "expo-router";

// Keep old links usable while sending first-time users to the current entry.
export default function WelcomeRoute() {
  return <Redirect href="/setup/discover" />;
}
