import React from "react";
import { useLocalSearchParams } from "expo-router";
import { PlanDetailView } from "../../../screens/plans/PlanRouteViews";

export default function PlanRoute() {
  const { ref } = useLocalSearchParams<{ ref?: string }>();
  return <PlanDetailView refId={typeof ref === "string" ? ref : undefined} />;
}
