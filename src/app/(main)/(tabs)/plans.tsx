import React from "react";
import { TabFrame } from "../../../components/TabFrame";
import { Body, Heading, Screen } from "../../../components/ui";

export default function PlansRoute() {
  return (
    <TabFrame>
      <Screen>
        <Heading>Plans</Heading>
        <Body>
          Plans will be available in a later update. Your practice and pause
          settings are available on Today.
        </Body>
      </Screen>
    </TabFrame>
  );
}
