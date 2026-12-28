import React from "react";
import { TabFrame } from "../../../components/TabFrame";
import { TodayScreen } from "../../../screens/M1Screens";
import { useM1 } from "../../../runtime/M1Provider";
import { useM1Navigation } from "../../../runtime/useM1Navigation";

export default function TodayRoute() {
  const { state, dispatch } = useM1();
  const navigation = useM1Navigation(state.setupComplete);
  return (
    <TabFrame>
      <TodayScreen state={state} dispatch={dispatch} {...navigation} />
    </TabFrame>
  );
}
