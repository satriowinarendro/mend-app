import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import {
  AppState,
  Keyboard,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import type {
  CapacityCommand,
  CapacityEvent,
  CapacityLevel,
  JournalCommand,
  JournalDay,
} from "../../features/journal/types";
import type { CapacityResult, CapacityServices } from "./capacityServices";
import { colors, fonts, radius, spacing } from "../../theme";
import { CapacitySheet, type CapacitySheetState } from "./CapacitySheet";
import { CapacityToast } from "./CapacityToast";
import { formatCapacityTime } from "./capacityTime";

// A journal draft must be resolved in the journal's own recovery UI first.
export class CapacityEditorBlocked extends Error {}

// The command committed, but the complete journal could not be reloaded.
export class CapacitySavedRefreshFailed extends Error {
  constructor(readonly result: CapacityResult | null) {
    super("Saved capacity could not be refreshed");
  }
}

type Task = {
  command: CapacityCommand | JournalCommand;
  kind: "capacity" | "thought";
  purpose: "log" | "correct" | "remove" | "undo" | "thought";
  eventId?: string;
};

interface Options {
  day: string;
  today: string;
  events: readonly CapacityEvent[];
  makeId: () => string;
  services: CapacityServices;
  applyCapacity?: (command: CapacityCommand) => Promise<CapacityResult | null>;
  applyThought?: (command: JournalCommand) => Promise<JournalDay | null>;
  onResult: (entry: CapacityResult | null) => void;
  onConflict?: () => void;
  onStartEdit?: () => void;
  onEditorBlocked?: () => void;
  onClose?: () => void;
  refresh?: () => Promise<void>;
  readOnly?: boolean;
  visible?: boolean;
  inTabs?: boolean;
}

export function useCapacityFlow(options: Options) {
  // Drafts are scoped to this mounted screen and never written to storage.
  const thoughtDrafts = useRef(new Map<string, string>());
  const dismissed = useRef(new Set<string>());
  const current = useRef(options);
  useLayoutEffect(() => {
    current.current = options;
  });
  const queue = useRef<Task[]>([]);
  const failed = useRef<Task | null>(null);
  const needsRefresh = useRef(false);
  const running = useRef<Promise<boolean> | null>(null);
  const mounted = useRef(true);
  const [sheet, setSheet] = useState<CapacitySheetState>(null);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errorKind, setErrorKind] = useState<
    "save" | "refresh" | "message" | null
  >(null);
  const [toast, setToast] = useState<CapacityEvent | null>(null);
  const [active, setActive] = useState(
    () =>
      AppState.currentState !== "background" &&
      AppState.currentState !== "inactive",
  );
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const [latestLocal, setLatestLocal] = useState<string | null>(null);

  useEffect(() => {
    const drafts = thoughtDrafts.current;
    mounted.current = true;
    const sub = AppState.addEventListener("change", (state) => {
      const visible = state === "active";
      setActive(visible);
      if (!visible) {
        Keyboard.dismiss();
        drafts.clear();
        for (const task of queue.current) {
          if (task.purpose === "thought")
            dismissed.current.add(task.command.id);
        }
        if (failed.current?.purpose === "thought") {
          queue.current = [];
          failed.current = null;
          setError(null);
          setErrorKind(null);
        }
        setDraft("");
        setSheet(null);
      }
    });
    return () => {
      mounted.current = false;
      drafts.clear();
      sub.remove();
      if (timer.current) clearTimeout(timer.current);
    };
  }, []);

  function showToast(event: CapacityEvent) {
    if (timer.current) clearTimeout(timer.current);
    setToast(event);
    timer.current = setTimeout(() => setToast(null), 4200);
  }

  function cancelFailure() {
    // Cancel only the failed intent. Independently tapped entries still run.
    if (queue.current[0] === failed.current) queue.current.shift();
    failed.current = null;
    setError(null);
    setErrorKind(null);
    if (queue.current.length) void run();
  }

  function close(discardFailed = false) {
    Keyboard.dismiss();
    if (sheet?.kind === "thought") {
      // Ordinary dismissal keeps the draft for this moment in this session.
      // Cancel save explicitly abandons the failed command and its draft.
      if (discardFailed && failed.current?.purpose === "thought")
        thoughtDrafts.current.delete(sheet.event.id);
      for (const task of queue.current) {
        if (task.purpose === "thought" && task.eventId === sheet.event.id)
          dismissed.current.add(task.command.id);
      }
      if (failed.current?.purpose === "thought") cancelFailure();
    } else if (failed.current) {
      cancelFailure();
    }
    setSheet(null);
    current.current.onClose?.();
  }

  function open(next: Exclude<CapacitySheetState, null>) {
    if (failed.current || needsRefresh.current) return;
    Keyboard.dismiss();
    if (next.kind === "thought")
      setDraft(thoughtDrafts.current.get(next.event.id) ?? "");
    setSheet(next);
  }

  function changeDraft(text: string) {
    if (sheet?.kind !== "thought") return;
    thoughtDrafts.current.set(sheet.event.id, text);
    setDraft(text);
  }

  async function drain(): Promise<boolean> {
    while (queue.current.length && !failed.current) {
      const task = queue.current[0];
      try {
        const result =
          task.kind === "capacity"
            ? await (
                current.current.applyCapacity ??
                current.current.services.applyCapacity
              )(task.command as CapacityCommand)
            : await (
                current.current.applyThought ??
                current.current.services.applyThought
              )(task.command as JournalCommand);
        queue.current.shift();
        if (!mounted.current || task.command.day !== current.current.day)
          continue;
        current.current.onResult(result);
        if (task.purpose === "log") {
          const event = result?.capacityEvents.find(
            (item) => item.id === task.command.id,
          );
          if (event) {
            setLatestLocal(event.id);
            showToast(event);
          }
          setSheet((previous) => (previous?.kind === "log" ? null : previous));
        } else if (task.purpose === "thought") {
          if (task.eventId) thoughtDrafts.current.delete(task.eventId);
          setSheet((previous) =>
            previous?.kind === "thought" && previous.event.id === task.eventId
              ? null
              : previous,
          );
          Keyboard.dismiss();
        } else if (task.purpose === "undo") {
          setLatestLocal((previous) =>
            previous === task.eventId ? null : previous,
          );
          setToast((previous) =>
            previous?.id === task.eventId ? null : previous,
          );
        } else {
          setSheet(null);
        }
      } catch (caught) {
        const conflict = caught as { name?: string };
        if (caught instanceof CapacityEditorBlocked) {
          queue.current = [];
          if (mounted.current) {
            setSheet(null);
            current.current.onEditorBlocked?.();
          }
          return false;
        }
        if (caught instanceof CapacitySavedRefreshFailed) {
          queue.current.shift();
          queue.current = [];
          needsRefresh.current = true;
          if (mounted.current && task.command.day === current.current.day) {
            current.current.onResult(caught.result);
            setSheet(null);
            setError("Saved to journal. The journal could not be refreshed.");
            setErrorKind("refresh");
          }
          return false;
        }
        if (conflict?.name === "JournalConflict") {
          queue.current.shift();
          if (mounted.current && task.command.day === current.current.day) {
            current.current.onConflict?.();
            setError(
              "This journal changed. Review the saved entry and try again.",
            );
            setErrorKind("message");
            setSheet(null);
          }
          continue;
        }
        if (dismissed.current.delete(task.command.id) || !mounted.current) {
          queue.current.shift();
          if (mounted.current) {
            setError("The save could not be confirmed. Check the journal.");
            setErrorKind("message");
          }
          continue;
        }
        failed.current = task;
        setError("The change could not be saved. Try again or cancel.");
        setErrorKind("save");
        return false;
      }
    }
    return !failed.current;
  }

  function run(): Promise<boolean> {
    if (running.current) return running.current;
    if (failed.current) return Promise.resolve(false);
    setBusy(true);
    const work = Promise.resolve()
      .then(drain)
      .finally(() => {
        running.current = null;
        if (mounted.current) setBusy(false);
      });
    running.current = work;
    return work;
  }

  function submit(task: Task) {
    if (failed.current || needsRefresh.current || current.current.readOnly)
      return;
    setError(null);
    setErrorKind(null);
    queue.current.push(task);
    void run();
  }

  function log(level: CapacityLevel) {
    if (sheet?.kind === "log" && running.current) return;
    if (current.current.day !== current.current.today) return;
    // Capture the exact local date and time at the tap, before any queued work.
    const command = current.current.services.captureLog(
      current.current.makeId(),
      level,
    );
    if (
      command.day !== current.current.day ||
      command.day !== current.current.today
    ) {
      setError("Today has changed. Open today’s journal to log a new moment.");
      setErrorKind("message");
      return;
    }
    submit({ kind: "capacity", purpose: "log", command });
  }

  function modify(event: CapacityEvent, level?: CapacityLevel, undo = false) {
    if (failed.current || needsRefresh.current || (running.current && !undo))
      return;
    if (
      undo &&
      queue.current.some(
        (task) => task.purpose === "undo" && task.eventId === event.id,
      )
    )
      return;
    const command: CapacityCommand = {
      id: current.current.makeId(),
      day: event.day,
      zone: event.zone,
      eventId: event.id,
      expectedRevision: event.revision,
      ...(level
        ? { type: "correct" as const, level }
        : { type: "remove" as const }),
    };
    submit({
      kind: "capacity",
      purpose: undo ? "undo" : level ? "correct" : "remove",
      command,
      eventId: event.id,
    });
  }

  function saveThought(event: CapacityEvent) {
    const text = (thoughtDrafts.current.get(event.id) ?? draft).trim();
    if (!text) {
      close();
      return;
    }
    const command: JournalCommand = {
      id: current.current.makeId(),
      day: event.day,
      zone: event.zone,
      type: "appendText",
      blockId: current.current.makeId(),
      text:
        formatCapacityTime(event.recordedAt, event.zone, event.offsetMinutes) +
        " · " +
        text,
    };
    submit({ kind: "thought", purpose: "thought", command, eventId: event.id });
  }

  function retry() {
    if (needsRefresh.current) {
      if (!current.current.refresh || busy) return;
      setBusy(true);
      void current.current
        .refresh()
        .then(
          () => {
            needsRefresh.current = false;
            setError(null);
            setErrorKind(null);
          },
          () =>
            setError("Saved to journal. The journal could not be refreshed."),
        )
        .finally(() => setBusy(false));
      return;
    }
    if (!failed.current) return;
    failed.current = null;
    setError(null);
    setErrorKind(null);
    void run();
  }

  const flush = useCallback((): Promise<boolean> => {
    if (failed.current) return Promise.resolve(false);
    return running.current ?? Promise.resolve(true);
  }, []);

  const events = options.events;
  const latest =
    events.find((item) => item.id === latestLocal) ?? events.at(-1);
  const undoEvent =
    toast &&
    events.some(
      (item) => item.id === toast.id && item.revision === toast.revision,
    )
      ? toast
      : null;
  const visibleError =
    error && !sheet ? (
      <View style={styles.error}>
        <Text accessibilityLiveRegion="polite" style={styles.errorText}>
          {error}
        </Text>
        <View style={styles.actions}>
          {errorKind === "save" || errorKind === "refresh" ? (
            <Pressable
              accessibilityRole="button"
              onPress={retry}
              style={styles.action}
            >
              <Text style={styles.actionText}>Retry</Text>
            </Pressable>
          ) : null}
          {errorKind !== "refresh" ? (
            <Pressable
              accessibilityRole="button"
              onPress={() =>
                failed.current ? cancelFailure() : setError(null)
              }
              style={styles.action}
            >
              <Text style={styles.actionText}>
                {errorKind === "save" ? "Cancel save" : "Dismiss"}
              </Text>
            </Pressable>
          ) : null}
        </View>
      </View>
    ) : null;
  const overlay = (
    <CapacitySheet
      sheet={sheet}
      events={events}
      busy={busy}
      error={errorKind === "save" ? error : null}
      draft={draft}
      readOnly={options.readOnly}
      thoughtPending={busy || errorKind === "save"}
      visible={active && options.visible !== false}
      onClose={() => close()}
      onCancelSave={() => close(true)}
      onLog={log}
      onInspect={(event) => open({ kind: "inspect", event })}
      onEdit={(event) => {
        if (current.current.readOnly) return;
        current.current.onStartEdit?.();
        open({ kind: "edit", event });
      }}
      onCorrect={(event, level) => modify(event, level)}
      onRemove={(event) => modify(event)}
      onThought={(event) => open({ kind: "thought", event })}
      onDraft={changeDraft}
      onSaveThought={saveThought}
      onRetry={retry}
    />
  );
  const notification =
    active && options.visible !== false && undoEvent ? (
      <CapacityToast
        inTabs={options.inTabs}
        onUndo={() => modify(undoEvent, undefined, true)}
      />
    ) : null;

  return {
    events,
    latest,
    open,
    close,
    log,
    overlay,
    notification,
    visibleError,
    flush,
    busy,
  };
}

const styles = StyleSheet.create({
  actions: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  action: {
    minHeight: 48,
    minWidth: 48,
    justifyContent: "center",
    paddingHorizontal: spacing.sm,
  },
  actionText: { fontFamily: fonts.strong, color: colors.action, fontSize: 16 },
  error: {
    padding: spacing.md,
    borderRadius: radius.control,
    backgroundColor: colors.peach,
  },
  errorText: { fontFamily: fonts.body, color: colors.text, fontSize: 16 },
});
