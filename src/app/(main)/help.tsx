import React from "react";
import { useRouter } from "expo-router";
import { ActionButton, Body, Card, Heading, Screen } from "../../components/ui";

export default function HelpRoute() {
  const router = useRouter();
  return (
    <Screen>
      <Heading>Help</Heading>
      <Card>
        <Heading>Take a pause</Heading>
        <Body>
          You can stop here. If someone is insulting or frightening you, you can
          step away when safe.
        </Body>
        <Body>
          Consider speaking privately with someone you trust, such as a trusted
          adult or counselor.
        </Body>
        <Body>If you are in immediate danger, seek local emergency help.</Body>
      </Card>
      <Body>
        You do not need to log anything or contact anyone to use this page.
      </Body>
      <ActionButton
        label="Back"
        onPress={() =>
          router.canGoBack() ? router.back() : router.replace("/today")
        }
      />
    </Screen>
  );
}
