import React, { useState } from "react";
import {
  ActionButton,
  Body,
  Card,
  Heading,
  Screen,
  TextAction,
} from "../components/ui";
import {
  canRecoverPreviousStore,
  isStoreFrozen,
  recoverPreviousStore,
  retryStorageRecovery,
} from "../storage/database";
import { assertUnlocked, getSession } from "./sessionState";

export function StorageFallback({
  error,
  retry,
}: {
  error: string | null;
  retry: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [failure, setFailure] = useState("");
  async function recover(previous = false) {
    if (busy) return;
    setBusy(true);
    setFailure("");
    try {
      assertUnlocked(getSession().epoch);
      if (previous) await recoverPreviousStore();
      else if (isStoreFrozen()) await retryStorageRecovery();
      retry();
    } catch {
      setFailure("Storage recovery could not be completed. Try again.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <Screen safeTop>
      <Heading>Mend</Heading>
      <Body accessibilityLiveRegion="polite">
        {failure || error || "Opening protected storage…"}
      </Body>
      {error ? (
        <ActionButton
          label="Try again"
          disabled={busy}
          onPress={() => void recover()}
        />
      ) : null}
      {error && canRecoverPreviousStore() ? (
        confirm ? (
          <Card>
            <Body>Recover the previous local store?</Body>
            <ActionButton
              label="Recover previous store"
              disabled={busy}
              onPress={() => void recover(true)}
            />
            <TextAction
              label="Cancel"
              disabled={busy}
              onPress={() => setConfirm(false)}
            />
          </Card>
        ) : (
          <TextAction
            label="Review previous store recovery"
            disabled={busy}
            onPress={() => setConfirm(true)}
          />
        )
      ) : null}
    </Screen>
  );
}
