import React, { useCallback, useRef } from "react";
import { Stack, useRouter } from "expo-router";
import * as Crypto from "expo-crypto";
import { TransitionRemindersScreen } from "../../../screens/settings/TransitionRemindersScreen";
import {
  deleteTransitionReminder,
  listTransitionReminders,
  saveTransitionReminder,
  type TransitionReminderDraft,
} from "../../../storage/transitionReminderRepository";
import {
  performReminderAction,
  settleTransitionReminderSave,
  transitionReminderPresentation,
} from "../../../runtime/reminders/reminderUi";

export default function TransitionRemindersRoute() {
  const router = useRouter();
  const pending = useRef(new Map<string, string>());
  const command = useCallback(
    async <T,>(
      payload: unknown,
      run: (id: string) => Promise<T>,
    ): Promise<T> => {
      const key = JSON.stringify(payload);
      let id = pending.current.get(key);
      if (!id) {
        id = Crypto.randomUUID();
        pending.current.set(key, id);
      }
      const result = await run(id);
      pending.current.delete(key);
      return result;
    },
    [],
  );
  const save = useCallback(
    (
      draft: TransitionReminderDraft,
      existing?: { id: string; revision: number },
      reviewConfirmed?: boolean,
    ) =>
      command(["save", draft, existing, reviewConfirmed], (id) =>
        saveTransitionReminder(draft, id, existing, reviewConfirmed),
      ),
    [command],
  );
  const remove = useCallback(
    (existing: { id: string; revision: number }) =>
      command(["remove", existing], (id) =>
        deleteTransitionReminder(existing.id, existing.revision, id),
      ),
    [command],
  );
  return (
    <>
      <Stack.Screen options={{ title: "Transition reminders" }} />
      <TransitionRemindersScreen
        list={listTransitionReminders}
        save={save}
        remove={remove}
        settle={settleTransitionReminderSave}
        readPresentation={transitionReminderPresentation}
        review={performReminderAction}
        back={() =>
          router.canGoBack() ? router.back() : router.replace("/settings")
        }
      />
    </>
  );
}
