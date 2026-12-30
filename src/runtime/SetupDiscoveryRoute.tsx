import React from "react";
import {
  SetupPreferencesScreen,
  SetupSituationsScreen,
  SetupSuggestionsScreen,
} from "../screens/SetupDiscoveryScreen";
import { useM1 } from "./M1Provider";
import { useSetupDraft } from "./SetupDraft";
import { useM1Navigation } from "./useM1Navigation";

const screens = {
  discover: SetupPreferencesScreen,
  situations: SetupSituationsScreen,
  suggestions: SetupSuggestionsScreen,
};

export function SetupDiscoveryRoute({ step }: { step: keyof typeof screens }) {
  const { state, dispatch } = useM1();
  const navigation = useM1Navigation(state.setupComplete);
  const draft = useSetupDraft();
  if (!draft) throw new Error("SetupDraftProvider is required");
  const Screen = screens[step];
  return (
    <Screen state={state} dispatch={dispatch} {...navigation} {...draft} />
  );
}
