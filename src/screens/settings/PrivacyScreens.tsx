import React, {
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { Alert } from "react-native";
import { waitForUnlocked } from "../../runtime/sessionState";
import {
  ActionButton,
  Body,
  Card,
  Heading,
  Screen,
  TextAction,
} from "../../components/ui";
import {
  canRecoverPreviousStore,
  recoverPreviousStore,
  retryStorageRecovery,
} from "../../storage/database";
import {
  cancelRestore,
  confirmDelete,
  confirmRestore,
  exportBackup,
  getPreview,
  publishPreview,
  stageRestore,
  subscribePreview,
} from "../../runtime/backupWorkflow";

type Common = { back: () => void; onReset: () => Promise<void> | void };
const failure =
  "The operation could not be completed. Your local data remains protected. Try again.";
export function BackupScreen({ back }: { back: () => void }) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  async function save() {
    if (busy) return;
    setBusy(true);
    setMessage("");
    try {
      if (await exportBackup()) {
        if (mounted.current) setMessage("Backup saved.");
        else {
          await waitForUnlocked();
          Alert.alert("Backup saved.");
        }
      }
    } catch {
      const error =
        "Backup could not be saved. An incomplete file may remain at the selected destination.";
      if (mounted.current) setMessage(error);
      else {
        await waitForUnlocked();
        Alert.alert("Backup not saved", error);
      }
    } finally {
      if (mounted.current) setBusy(false);
    }
  }
  return (
    <Screen>
      <Heading>Save an unencrypted backup?</Heading>
      <Body>
        Anyone with this file can read or change your journal, notes and plans.
        Mend’s lock won’t protect it. A cloud folder may sync it. Deleting your
        data in Mend won’t delete the file.
      </Body>
      {message ? <Body accessibilityLiveRegion="polite">{message}</Body> : null}
      <ActionButton
        label="Choose where to save"
        disabled={busy}
        onPress={() => void save()}
      />
      <TextAction label="Cancel" disabled={busy} onPress={back} />
    </Screen>
  );
}
export function RestoreBackupScreen({ back, onReset }: Common) {
  const preview = useSyncExternalStore(
    subscribePreview,
    getPreview,
    getPreview,
  );
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [recovery, setRecovery] = useState(false);
  const mounted = useRef(false);
  const [reviewRecovery, setReviewRecovery] = useState(false);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      queueMicrotask(() => {
        if (mounted.current) return;
        const current = getPreview();
        if (current) {
          publishPreview(null);
          void cancelRestore(current.token).catch(() => {});
        }
      });
    };
  }, []);
  async function choose() {
    if (busy) return;
    setBusy(true);
    setMessage("");
    try {
      const next = await stageRestore();
      if (next) publishPreview(next);
    } catch {
      if (mounted.current) {
        setMessage(
          "This backup could not be validated or prepared. Check the file and try again.",
        );
      }
    } finally {
      if (mounted.current) setBusy(false);
    }
  }
  async function cancel() {
    if (!preview || busy) return;
    setBusy(true);
    try {
      await cancelRestore(preview.token);
      publishPreview(null);
      setMessage("Restore cancelled.");
    } catch {
      setRecovery(true);
      setMessage(failure);
    } finally {
      setBusy(false);
    }
  }
  async function replace() {
    if (!preview || busy) return;
    setBusy(true);
    const t = preview.token;
    publishPreview(null);
    try {
      await confirmRestore(t);
      await onReset();
    } catch {
      setRecovery(true);
      setMessage(failure);
    } finally {
      if (mounted.current) setBusy(false);
    }
  }
  async function retry(previous = false) {
    setBusy(true);
    try {
      if (previous) await recoverPreviousStore();
      else await retryStorageRecovery();
      await onReset();
    } catch {
      setMessage(failure);
    } finally {
      if (mounted.current) setBusy(false);
    }
  }
  return (
    <Screen>
      <Heading>{preview ? "Preview restore" : "Restore backup"}</Heading>
      {preview ? (
        <>
          <Card>
            <Body>
              Backup date: {new Date(preview.date).toLocaleDateString()}
            </Body>
            <Body>
              {preview.practices} active practices · {preview.plans} plans ·{" "}
              {preview.notes} notes · {preview.journalDays} journal days
            </Body>
            {preview.empty ? (
              <Body>This backup contains no personal records.</Body>
            ) : null}
          </Card>
          <Body>
            This file can be edited. Use only a backup you trust. Restoring
            replaces the data on this device. Imported reminders stay off until
            reviewed.
          </Body>
          <ActionButton
            label="Replace local data"
            disabled={busy}
            onPress={() => void replace()}
          />
          <TextAction
            label="Cancel"
            disabled={busy}
            onPress={() => void cancel()}
          />
        </>
      ) : recovery ? (
        <>
          <ActionButton
            label="Try recovery again"
            disabled={busy}
            onPress={() => void retry()}
          />
          {canRecoverPreviousStore() ? (
            reviewRecovery ? (
              <Card>
                <Body>Recover the previous local store?</Body>
                <ActionButton
                  label="Recover previous store"
                  disabled={busy}
                  onPress={() => void retry(true)}
                />
                <TextAction
                  label="Cancel"
                  disabled={busy}
                  onPress={() => setReviewRecovery(false)}
                />
              </Card>
            ) : (
              <TextAction
                label="Review previous store recovery"
                disabled={busy}
                onPress={() => setReviewRecovery(true)}
              />
            )
          ) : null}
        </>
      ) : (
        <>
          <Body>
            Choose a Mend JSON backup to preview before replacing local data.
          </Body>
          <ActionButton
            label="Choose backup"
            disabled={busy}
            onPress={() => void choose()}
          />
          <TextAction label="Back" disabled={busy} onPress={back} />
        </>
      )}
      {message ? <Body accessibilityLiveRegion="polite">{message}</Body> : null}
    </Screen>
  );
}
export function DeleteAllScreen({ back, onReset }: Common) {
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [recover, setRecover] = useState(false);
  async function remove() {
    if (busy) return;
    setBusy(true);
    try {
      await confirmDelete(recover);
      await onReset();
    } catch {
      setRecover(true);
      setError(failure);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Screen>
      <Heading>{confirm ? "Delete all local data?" : "Delete all"}</Heading>
      <Body>
        This removes Mend data, app lock settings and local reminders from this
        device. Backup files you saved separately remain yours.
      </Body>
      {error ? <Body accessibilityLiveRegion="polite">{error}</Body> : null}
      <ActionButton
        label={
          recover ? "Try recovery again" : confirm ? "Delete all" : "Continue"
        }
        disabled={busy}
        onPress={() => (confirm ? void remove() : setConfirm(true))}
      />
      <TextAction label="Cancel" disabled={busy || recover} onPress={back} />
    </Screen>
  );
}
