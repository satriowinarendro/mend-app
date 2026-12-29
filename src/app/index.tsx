import React from "react";
import { Redirect } from "expo-router";
import { useM1 } from "../runtime/M1Provider";

export default function Index() {
  const { state } = useM1();
  return <Redirect href={state.setupComplete ? "/today" : "/setup/discover"} />;
}
