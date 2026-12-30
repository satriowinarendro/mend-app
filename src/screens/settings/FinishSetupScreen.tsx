import React from "react";
import {
  ActionButton,
  Body,
  Card,
  Heading,
  Screen,
  TextAction,
} from "../../components/ui";
import { getPractice } from "../../features/practices/catalog";
import {
  CapacityReminderAction,
  DailyCheckInAction,
} from "./DailyCheckInControls";

export function FinishSetupScreen({
  activeIds,
  addPractice,
  openCapacityReminders,
  continueToToday,
  refreshKey = 0,
}: {
  activeIds: string[];
  addPractice: () => void;
  openCapacityReminders: () => void;
  continueToToday: () => void;
  refreshKey?: number;
}) {
  return (
    <Screen safeTop>
      <Heading>Finish setup</Heading>
      <Body>
        Your main practice is saved. You can set up anything else now or
        continue to Today.
      </Body>
      <Card>
        <Body>Main practice</Body>
        <Heading>{getPractice(activeIds[0])?.label ?? "Practice"}</Heading>
        {activeIds.slice(1).map((id) => (
          <Body key={id}>{getPractice(id)?.label ?? "Practice"}</Body>
        ))}
        {activeIds.length < 3 ? (
          <TextAction label="Add another practice" onPress={addPractice} />
        ) : null}
      </Card>
      <Heading>Optional reminders</Heading>
      <DailyCheckInAction refreshKey={refreshKey} />
      <CapacityReminderAction
        open={openCapacityReminders}
        refreshKey={refreshKey}
      />
      <ActionButton label="Continue to Today" onPress={continueToToday} />
    </Screen>
  );
}
