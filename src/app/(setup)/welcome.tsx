import React from "react";
import { WelcomeScreen } from "../../screens/M1Screens";
import { useM1 } from "../../runtime/M1Provider";
import { useM1Navigation } from "../../runtime/useM1Navigation";
import { useSetupDraft } from "../../runtime/SetupDraft";

export default function WelcomeRoute() {
  const { state, dispatch } = useM1();
  const navigation = useM1Navigation(state.setupComplete);
  const setupDraft = useSetupDraft();
  return (
    <WelcomeScreen
      state={state}
      dispatch={dispatch}
      {...navigation}
      {...(setupDraft ?? {})}
    />
  );
}
