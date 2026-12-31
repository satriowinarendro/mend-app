import React, {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import {
  AppState,
  Keyboard,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
  type TextInputInstance,
  type TextInputSelectionChangeEvent,
} from "react-native";
import { Action, Copy } from "../M1Shared";
import { TextAction } from "../../components/ui";
import {
  FormTextInput as TextInput,
  KeyboardScrollView,
  SafeAreaFrame,
} from "../../components/layout";
import { colors, fonts, radius, spacing } from "../../theme";
import { localClock } from "../../features/today/rules";
import type { Safety } from "../../features/practices/catalog";
import { JournalEditor } from "../../features/journal/editor";
import {
  getJournalOffer,
  type AnswerBlock,
} from "../../features/journal/guidance";
import type {
  CapacityCommand,
  JournalAnswerSnapshot,
  JournalBlock,
  JournalCommand,
  JournalDay,
  JournalNeighbors,
  JournalPrompt,
} from "../../features/journal/types";
import { JournalGuidancePanel } from "./JournalGuidancePanel";
import { CapacityChart } from "../capacity/CapacityChart";
import { formatCapacityTime } from "../capacity/capacityTime";
import {
  CapacityEditorBlocked,
  CapacitySavedRefreshFailed,
  useCapacityFlow,
} from "../capacity/useCapacityFlow";
import type { CapacityServices } from "../capacity/capacityServices";

export interface JournalScreenProps {
  day: string;
  today: string;
  zone: string;
  entry: JournalDay | null;
  neighbors: JournalNeighbors;
  activeIds: string[];
  safety: Safety;
  applyCommand: (command: JournalCommand) => Promise<JournalDay | null>;
  capacityServices: CapacityServices;
  makeId: () => string;
  onDate: (day: string) => void;
  onClose: () => void;
  openPlan: () => void;
  findPractice: () => void;
  reserveOffer?: (
    day: string,
    promptId: string,
    version: number,
  ) => Promise<boolean>;
  onCommitted?: (entry: JournalDay | null) => void;
  now?: () => number;
  foreground?: boolean;
  initialQuickCheckIn?: boolean;
}

export interface JournalScreenHandle {
  requestLeave: (continuation: () => void) => void;
  flush: () => Promise<boolean>;
  discard: () => void;
  hasUnsaved: () => boolean;
}

type Selection = { start: number; end: number };
type Panel = "quick" | "write" | null;

function formatDay(day: string) {
  const date = new Date(day + "T12:00:00");
  return date.toLocaleDateString(undefined, {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
  });
}

function textOf(block: JournalBlock | undefined) {
  return block && block.kind !== "answer" ? block.text : "";
}

function lastText(blocks: JournalBlock[]) {
  return [...blocks].reverse().find((block) => block.kind === "text");
}

function formatTime(timestamp: number, zone: string) {
  if (!timestamp) return "";
  try {
    return new Intl.DateTimeFormat(undefined, {
      hour: "numeric",
      minute: "2-digit",
      timeZone: zone,
    }).format(timestamp);
  } catch {
    return "";
  }
}

// The active field grows with its content so the surrounding journal scrolls
// as one surface. Its key changes only when the person selects another block.
function JournalTextField({
  block,
  placeholder,
  busy,
  expanded,
  inputRef,
  onFocus,
  onSelectionChange,
  onChangeText,
}: {
  block: Exclude<JournalBlock, { kind: "answer" }>;
  placeholder?: string;
  busy: boolean;
  expanded: boolean;
  inputRef: (input: TextInputInstance | null) => void;
  onFocus: () => void;
  onSelectionChange: (event: TextInputSelectionChangeEvent) => void;
  onChangeText: (text: string) => void;
}) {
  return (
    <View style={[styles.fieldFrame, expanded && styles.expand]}>
      {/* The hidden text follows the same typography and width as the input.
          It can shrink after deletion on both native and web. */}
      <View
        pointerEvents="none"
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={styles.measurement}
      >
        <Text
          numberOfLines={block.kind === "marker" ? 1 : undefined}
          style={styles.prose}
        >
          {block.text + "\u200b"}
        </Text>
      </View>
      <TextInput
        ref={inputRef}
        accessibilityLabel={
          block.kind === "text"
            ? "Journal writing"
            : block.kind === "prompt"
              ? "Edit writing question"
              : "Edit time marker"
        }
        multiline={block.kind !== "marker"}
        scrollEnabled={false}
        underlineColorAndroid="transparent"
        selectionColor={colors.action}
        placeholder={placeholder}
        placeholderTextColor={colors.muted}
        value={block.text}
        editable={!busy}
        onFocus={onFocus}
        onSelectionChange={onSelectionChange}
        onChangeText={onChangeText}
        style={styles.inlineInput}
      />
    </View>
  );
}

function GuidanceButton({
  label,
  disabled,
  onPress,
  inToolbar = false,
  stacked = false,
}: {
  label: string;
  disabled: boolean;
  onPress: () => void;
  inToolbar?: boolean;
  stacked?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.guidanceButton,
        inToolbar && styles.toolButton,
        stacked && styles.stackedToolButton,
        pressed && styles.pressed,
      ]}
    >
      <Text style={styles.inlineActionText}>{label}</Text>
    </Pressable>
  );
}

export const JournalScreen = forwardRef<
  JournalScreenHandle,
  JournalScreenProps
>(function JournalScreen(props, ref) {
  const {
    day,
    today,
    zone,
    entry,
    neighbors,
    activeIds,
    safety,
    makeId,
    onDate,
    onClose,
    openPlan,
    findPractice,
    reserveOffer,
  } = props;
  const latest = useRef(props);
  latest.current = props;
  const [editor] = useState(
    () =>
      new JournalEditor({
        day,
        zone,
        entry,
        makeId,
        applyCommand: (command) => latest.current.applyCommand(command),
        now: () => (latest.current.now ?? Date.now)(),
        onCommitted: (result) => latest.current.onCommitted?.(result),
      }),
  );
  const snapshot = useSyncExternalStore(
    editor.subscribe,
    editor.getSnapshot,
    editor.getSnapshot,
  );
  const [selectedBlock, setSelectedBlock] = useState<string | null>(
    () => lastText(snapshot.blocks)?.id ?? null,
  );
  const activeBlock =
    snapshot.blocks.find(
      (block) => block.id === selectedBlock && block.kind !== "answer",
    ) ?? lastText(snapshot.blocks);
  const [editing, setEditing] = useState(
    () => day === today && !entry?.archived,
  );
  const [panel, setPanel] = useState<Panel>(() =>
    props.initialQuickCheckIn && day === today && !entry?.archived
      ? "quick"
      : null,
  );
  const [actionsOpen, setActionsOpen] = useState(false);
  const [initialPracticeId, setInitialPracticeId] = useState<
    string | undefined
  >();
  const [active, setActive] = useState(
    () =>
      AppState.currentState !== "background" &&
      AppState.currentState !== "inactive",
  );
  const [recovery, setRecovery] = useState(false);
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState<{
    type: "remove";
    block: JournalBlock;
  } | null>(null);
  const [operationError, setOperationError] = useState(false);
  const [offer, setOffer] = useState<{
    prompt: JournalPrompt;
    practiceId: string | undefined;
  } | null>(null);
  const offerAttempted = useRef(false);
  const pendingLeave = useRef<(() => void) | null>(null);
  const pendingPanelAction = useRef<(() => void) | null>(null);
  const operation = useRef(false);
  const inputs = useRef(new Map<string, TextInputInstance>());
  const selections = useRef(new Map<string, Selection>());
  const focused = useRef<string | null>(null);
  const panelFocus = useRef<string | null>(null);
  const focusNext = useRef<string | null>(null);
  const disposal = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const current = editor.getEntry();
  const masked = !active || props.foreground === false;
  const archived = !!current?.archived;
  const todayEditor = day === today && editing && !archived;
  const { width, fontScale } = useWindowDimensions();
  const stackedTools = width / Math.max(1, fontScale) < 330;

  // Capacity writes and prose saves share the same journal. Flush the editor
  // before a capacity operation, then sync the complete dated snapshot.
  async function writeCapacity(command: CapacityCommand) {
    setBusy(true);
    try {
      if (!(await editor.flush())) throw new CapacityEditorBlocked();
      const result =
        await latest.current.capacityServices.applyCapacity(command);
      try {
        await refreshJournal();
      } catch {
        throw new CapacitySavedRefreshFailed(result);
      }
      return result;
    } finally {
      setBusy(false);
    }
  }

  async function refreshJournal() {
    const updated = await latest.current.capacityServices.readEntry(day);
    editor.sync(updated);
    latest.current.onCommitted?.(updated);
  }

  async function writeThought(command: JournalCommand) {
    setBusy(true);
    try {
      if (!(await editor.flush())) throw new CapacityEditorBlocked();
      const updated = await latest.current.applyCommand(command);
      editor.sync(updated);
      latest.current.onCommitted?.(updated);
      return updated;
    } finally {
      setBusy(false);
    }
  }

  const capacity = useCapacityFlow({
    day,
    today,
    events: current?.capacityEvents ?? [],
    makeId,
    services: props.capacityServices,
    applyCapacity: writeCapacity,
    applyThought: writeThought,
    onResult: () => undefined,
    onConflict: () => {
      void refreshJournal().catch(() => undefined);
    },
    onEditorBlocked: () => setRecovery(true),
    refresh: refreshJournal,
    onStartEdit: () => setEditing(true),
    readOnly: archived,
  });
  const flushCapacity = capacity.flush;

  useEffect(() => {
    editor.sync(entry);
  }, [editor, entry]);

  useEffect(() => {
    if (disposal.current) clearTimeout(disposal.current);
    const subscription = AppState.addEventListener("change", (state) => {
      const visible = state === "active";
      setActive(visible);
      if (!visible) {
        // Mask immediately. The write can finish independently if the OS allows it.
        Keyboard.dismiss();
        void editor.flush();
      } else {
        void editor.flush().then(() => editor.resume());
      }
    });
    return () => {
      subscription.remove();
      disposal.current = setTimeout(() => editor.dispose(), 0);
    };
  }, [editor]);

  const leave = useCallback(
    (continuation: () => void) => {
      if (operation.current || pendingLeave.current) return;
      pendingLeave.current = continuation;
      operation.current = true;
      setBusy(true);
      void flushCapacity()
        .then((ok) => (ok ? editor.flush() : false))
        .then((ok) => {
          operation.current = false;
          setBusy(false);
          if (!ok) {
            if (editor.getSnapshot().failure) setRecovery(true);
            else pendingLeave.current = null;
            return;
          }
          const next = pendingLeave.current;
          pendingLeave.current = null;
          next?.();
        });
    },
    [editor, flushCapacity],
  );

  useImperativeHandle(ref, () => ({
    requestLeave: (continuation) => {
      if (recovery) return;
      if (actionsOpen) {
        closeActions();
        return;
      }
      if (panel) {
        closePanel();
        return;
      }
      leave(continuation);
    },
    flush: editor.flush,
    discard: editor.discard,
    hasUnsaved: editor.hasUnsaved,
  }));

  function attemptOffer() {
    if (offerAttempted.current || !reserveOffer) return;
    const time = (latest.current.now ?? Date.now)();
    const eligible = (time: number) => {
      const state = latest.current;
      return (
        state.day === state.today &&
        localClock(new Date(time)).day === state.day &&
        !state.safety.contactPaused &&
        !state.safety.fullPaused &&
        !state.safety.rest &&
        (state.foreground ??
          (AppState.currentState === "active" || AppState.currentState == null))
      );
    };
    if (!eligible(time)) return;
    offerAttempted.current = true;
    const prompt = getJournalOffer(day, activeIds, safety);
    if (!prompt) return;
    void Promise.resolve()
      .then(() => reserveOffer(day, prompt.id, 1))
      .then((reserved) => {
        const state = latest.current;
        if (
          reserved &&
          eligible((state.now ?? Date.now)()) &&
          state.activeIds[0] === activeIds[0] &&
          getJournalOffer(state.day, state.activeIds, state.safety)?.id ===
            prompt.id
        )
          setOffer({ prompt, practiceId: activeIds[0] });
      })
      .catch(() => undefined);
  }

  function change(block: JournalBlock, text: string) {
    if (block.kind === "answer") return;
    const nextId = editor.change(block.id, block.kind, text);
    if (block.kind === "text" && text.trim()) attemptOffer();
    if (nextId !== block.id) {
      focusNext.current = nextId;
      setSelectedBlock(nextId);
    }
  }

  function activate(id: string) {
    focusNext.current = id;
    setSelectedBlock(id);
    // Activating the already selected field does not cause a render.
    if (activeBlock?.id === id) {
      focusNext.current = null;
      inputs.current.get(id)?.focus();
    }
  }

  useEffect(() => {
    const id = focusNext.current;
    if (!id || panel || masked) return;
    focusNext.current = null;
    requestAnimationFrame(() => inputs.current.get(id)?.focus());
  }, [snapshot, selectedBlock, panel, masked]);

  function openPanel(mode: Exclude<Panel, null>, practiceId?: string) {
    if (busy) return;
    panelFocus.current = focused.current;
    Keyboard.dismiss();
    setInitialPracticeId(practiceId);
    setPanel(mode);
    setOffer(null);
  }

  function closePanel() {
    setPanel(null);
    setInitialPracticeId(undefined);
    restoreFieldFocus();
  }

  function restoreFieldFocus() {
    const id = panelFocus.current;
    panelFocus.current = null;
    if (id)
      requestAnimationFrame(() => {
        const input = inputs.current.get(id);
        if (input) {
          input.focus();
          const selection = selections.current.get(id);
          if (selection) {
            const selectable = input as TextInputInstance & {
              setSelectionRange?: (start: number, end: number) => void;
            };
            if (typeof selectable.setSelection === "function")
              selectable.setSelection(selection.start, selection.end);
            else selectable.setSelectionRange?.(selection.start, selection.end);
          }
        }
      });
  }

  function openActions() {
    if (busy) return;
    panelFocus.current = focused.current;
    Keyboard.dismiss();
    setActionsOpen(true);
  }

  function closeActions() {
    if (operation.current) return;
    setActionsOpen(false);
    restoreFieldFocus();
  }

  function leaveForAction(action: () => void) {
    leave(() => {
      panelFocus.current = null;
      setActionsOpen(false);
      action();
    });
  }

  function base() {
    return { id: makeId(), day, zone };
  }

  // Construct revisions after any pending prose has committed.
  async function perform(build: () => JournalCommand, after?: () => void) {
    if (operation.current) return;
    operation.current = true;
    setBusy(true);
    try {
      if (!(await editor.flush())) {
        setRecovery(true);
        return;
      }
      const command = build();
      pendingPanelAction.current = after ?? (() => undefined);
      const ok = await editor.commit(command);
      if (!ok) {
        setRecovery(true);
        return;
      }
      pendingPanelAction.current = null;
      after?.();
    } catch {
      setOperationError(true);
      setRecovery(true);
    } finally {
      operation.current = false;
      setBusy(false);
    }
  }

  function focusAfterPrompt() {
    const blocks = editor.getSnapshot().blocks;
    const lastPrompt = [...blocks]
      .reverse()
      .find((block) => block.kind === "prompt");
    if (lastPrompt) {
      const index = blocks.findIndex((block) => block.id === lastPrompt.id);
      const reply = blocks[index + 1];
      if (reply?.kind === "text") {
        focusNext.current = reply.id;
        setSelectedBlock(reply.id);
      }
    }
    setPanel(null);
    setInitialPracticeId(undefined);
  }

  function addPrompt(prompt: JournalPrompt) {
    void perform(
      () => ({ ...base(), type: "appendPrompt", blockId: makeId(), prompt }),
      () => {
        setOffer(null);
        focusAfterPrompt();
      },
    );
  }

  function addTemplate(prompts: JournalPrompt[]) {
    if (!prompts.length) return;
    void perform(
      () => ({
        ...base(),
        type: "appendTemplate",
        blocks: prompts.map((prompt) => ({ blockId: makeId(), prompt })),
      }),
      focusAfterPrompt,
    );
  }

  function answer(answer: JournalAnswerSnapshot) {
    void perform(() => {
      const saved = editor
        .getEntry()
        ?.blocks.find(
          (block) =>
            block.kind === "answer" &&
            block.answer.practiceId === answer.practiceId,
        );
      return {
        ...base(),
        type: "setAnswer",
        blockId: saved?.id ?? makeId(),
        answer,
        expectedRevision: saved?.revision ?? null,
      };
    }, closePanel);
  }

  function removeAnswer(practiceId: string) {
    void perform(() => {
      const saved = editor
        .getEntry()
        ?.blocks.find(
          (block) =>
            block.kind === "answer" && block.answer.practiceId === practiceId,
        );
      if (!saved) throw new Error("Answer unavailable");
      return {
        ...base(),
        type: "removeAnswer",
        blockId: saved.id,
        practiceId,
        expectedRevision: saved.revision,
      };
    }, closePanel);
  }

  function removeBlock(block: JournalBlock) {
    void perform(
      () => {
        const saved = editor
          .getEntry()
          ?.blocks.find((item) => item.id === block.id);
        if (!saved) throw new Error("Block unavailable");
        return {
          ...base(),
          type: "removeBlock",
          blockId: saved.id,
          expectedRevision: saved.revision,
        };
      },
      () => setConfirm(null),
    );
  }

  function archive(restore: boolean) {
    void perform(
      () => ({
        ...base(),
        type: restore ? "restore" : "archive",
        expectedRevision: editor.getEntry()!.revision,
      }),
      () => {
        setConfirm(null);
        setEditing(restore && day === today);
      },
    );
  }

  async function recover(choice: "retry" | "draft" | "saved") {
    if (operation.current) return;
    operation.current = true;
    setBusy(true);
    try {
      if (operationError) {
        setOperationError(false);
        setRecovery(false);
        return;
      }
      if (choice !== "retry") {
        editor.resolveConflict(choice === "draft");
        if (choice === "saved") pendingPanelAction.current = null;
      }
      const ok = await editor.retry();
      if (!ok) return;
      setRecovery(false);
      if (pendingPanelAction.current) {
        const after = pendingPanelAction.current;
        pendingPanelAction.current = null;
        after();
      }
      const next = pendingLeave.current;
      pendingLeave.current = null;
      next?.();
    } finally {
      operation.current = false;
      setBusy(false);
    }
  }

  function stay() {
    pendingLeave.current = null;
    setOperationError(false);
    setRecovery(false);
  }

  function done() {
    if (day === today) leave(onClose);
    else
      leave(() => {
        Keyboard.dismiss();
        setEditing(false);
      });
  }

  const answers = snapshot.blocks.filter(
    (block): block is AnswerBlock => block.kind === "answer",
  );
  const failure = snapshot.failure;
  const failureBlock =
    failure?.kind === "conflict"
      ? failure.current?.blocks.find((block) => block.id === failure.blockId)
      : undefined;
  const draftBlock =
    failure?.kind === "conflict"
      ? snapshot.blocks.find((block) => block.id === failure.blockId)
      : undefined;
  const visibleOffer =
    offer &&
    day === today &&
    localClock(new Date((props.now ?? Date.now)())).day === day &&
    !safety.contactPaused &&
    !safety.fullPaused &&
    !safety.rest &&
    activeIds[0] === offer.practiceId &&
    getJournalOffer(day, activeIds, safety)?.id === offer.prompt.id
      ? offer.prompt
      : null;
  const tail = lastText(snapshot.blocks);
  const expandTail =
    editing &&
    !archived &&
    tail?.id === activeBlock?.id &&
    snapshot.blocks.every((block) => block.kind === "text") &&
    snapshot.blocks.filter((block) => block.kind === "text" && !!block.text)
      .length <= 1;
  const firstText = snapshot.blocks.find(
    (block) => block.kind === "text" && !!block.text,
  );
  const showPaper =
    (editing && !archived) ||
    snapshot.blocks.some(
      (block) => block.kind === "answer" || !!block.text.trim(),
    );
  const initialTime = useRef(
    entry?.blocks.find((block) => block.kind === "text" && !!block.text)
      ?.createdAt ?? 0,
  );
  let passageNumber = 0;
  const chart = (
    <CapacityChart
      events={current?.capacityEvents ?? []}
      formatTime={formatCapacityTime}
      onEdit={(event) =>
        capacity.open({
          kind: editing && !archived ? "edit" : "inspect",
          event,
        })
      }
      onViewList={() => capacity.open({ kind: "list" })}
      onLogNow={
        day === today && !archived
          ? () => capacity.open({ kind: "log" })
          : undefined
      }
    />
  );

  if (masked)
    return <View style={styles.mask} accessibilityLabel="Journal hidden" />;

  return (
    <SafeAreaFrame
      edges={
        day === today
          ? ["top", "left", "right", "bottom"]
          : ["left", "right", "bottom"]
      }
      style={styles.root}
    >
      <View
        style={[styles.root, (panel || recovery) && styles.hidden]}
        pointerEvents={panel || recovery || actionsOpen ? "none" : "auto"}
        accessibilityElementsHidden={!!panel || recovery || actionsOpen}
        importantForAccessibility={
          panel || recovery || actionsOpen ? "no-hide-descendants" : "auto"
        }
      >
        {day === today ? (
          <View style={styles.header}>
            <TextAction
              label="Back"
              disabled={busy}
              onPress={() => leave(onClose)}
            />
            {todayEditor ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Journal actions"
                accessibilityHint="Open journal actions"
                accessibilityState={{ disabled: busy, expanded: actionsOpen }}
                disabled={busy}
                onPress={openActions}
                style={({ pressed }) => [
                  styles.more,
                  pressed && styles.pressed,
                ]}
              >
                <Text importantForAccessibility="no" style={styles.moreText}>
                  ⋯
                </Text>
              </Pressable>
            ) : null}
          </View>
        ) : (
          <View style={styles.statusBar}>
            <Text accessibilityLiveRegion="polite" style={styles.statusText}>
              {snapshot.status === "saving"
                ? "Saving…"
                : snapshot.status === "dirty"
                  ? "Unsaved changes"
                  : snapshot.status === "failed" ||
                      snapshot.status === "conflict"
                    ? "Changes need attention"
                    : current
                      ? "Saved"
                      : "Nothing saved yet"}
            </Text>
            {failure ? (
              <Action label="Review save" onPress={() => setRecovery(true)} />
            ) : null}
            <View style={styles.row}>
              {editing && !archived ? (
                <Action primary label="Done" disabled={busy} onPress={done} />
              ) : null}
              <TextAction
                label="Back"
                disabled={busy}
                onPress={() => leave(onClose)}
              />
            </View>
          </View>
        )}
        <KeyboardScrollView
          style={styles.root}
          contentContainerStyle={styles.content}
          contentInsetAdjustmentBehavior="automatic"
          keyboardShouldPersistTaps="handled"
        >
          <Text accessibilityRole="header" style={styles.title}>
            {day === today ? "Today’s journal" : "Daily journal"}
          </Text>
          <View style={styles.dateRow}>
            <Text style={styles.date}>{formatDay(day)}</Text>
            {day === today ? (
              <Text accessibilityLiveRegion="polite" style={styles.statusText}>
                {snapshot.status === "saving"
                  ? "Saving…"
                  : snapshot.status === "dirty"
                    ? "Unsaved changes"
                    : snapshot.status === "failed" ||
                        snapshot.status === "conflict"
                      ? "Changes need attention"
                      : current
                        ? "Saved"
                        : "Nothing saved yet"}
              </Text>
            ) : null}
          </View>
          {day === today && failure ? (
            <Action label="Review save" onPress={() => setRecovery(true)} />
          ) : null}
          {neighbors.previous || neighbors.next ? (
            <View style={styles.row}>
              <Action
                label="Previous day"
                disabled={!neighbors.previous || busy}
                onPress={() =>
                  neighbors.previous && leave(() => onDate(neighbors.previous!))
                }
              />
              <Action
                label="Next day"
                disabled={!neighbors.next || busy}
                onPress={() =>
                  neighbors.next && leave(() => onDate(neighbors.next!))
                }
              />
            </View>
          ) : null}
          {archived ? (
            <>
              <Copy>
                This journal is archived. Restore it before making changes.
              </Copy>
              <Action
                label="Restore journal"
                disabled={busy}
                onPress={() => archive(true)}
              />
            </>
          ) : !editing ? (
            <Action primary label="Edit" onPress={() => setEditing(true)} />
          ) : null}
          {!todayEditor ? chart : null}
          {!todayEditor ? capacity.visibleError : null}
          {todayEditor ? (
            <View
              testID="journal-writing-tools"
              style={[styles.tools, stackedTools && styles.toolsStacked]}
            >
              <GuidanceButton
                inToolbar
                stacked={stackedTools}
                label="Quick check-in"
                disabled={busy}
                onPress={() => openPanel("quick")}
              />
              <View
                accessible={false}
                style={
                  stackedTools ? styles.toolDividerStacked : styles.toolDivider
                }
              />
              <GuidanceButton
                inToolbar
                stacked={stackedTools}
                label="Help me write"
                disabled={busy}
                onPress={() => openPanel("write")}
              />
            </View>
          ) : null}
          {showPaper ? (
            <View
              testID="journal-writing-surface"
              style={[
                styles.paper,
                editing && !archived && styles.editablePaper,
              ]}
            >
              {snapshot.blocks.map((block, index) => {
                if (block.kind === "answer") {
                  const time = formatTime(
                    block.createdAt || block.answeredAt,
                    zone,
                  );
                  const label =
                    block.answer.practiceLabel ?? block.answer.practiceId;
                  return (
                    <View
                      key={block.id}
                      style={[
                        styles.answerCard,
                        todayEditor && styles.quietAnswer,
                      ]}
                    >
                      <Text style={styles.cardHeading}>
                        {time ? time + " / " : ""}
                        {todayEditor ? "PRACTICE CHECK-IN" : "QUICK CHECK-IN"}
                      </Text>
                      <Text selectable style={styles.prose}>
                        {block.answer.question}
                      </Text>
                      <View style={styles.answerRow}>
                        <Text style={styles.answerText}>
                          {block.answer.answerLabel}
                        </Text>
                        {editing && !archived ? (
                          <Pressable
                            accessibilityRole="button"
                            accessibilityLabel={"Edit answer for " + label}
                            disabled={busy}
                            onPress={() =>
                              openPanel("quick", block.answer.practiceId)
                            }
                            style={({ pressed }) => [
                              styles.inlineAction,
                              pressed && styles.pressed,
                            ]}
                          >
                            <Text style={styles.inlineActionText}>Edit</Text>
                          </Pressable>
                        ) : null}
                      </View>
                    </View>
                  );
                }
                if (block.kind === "text") passageNumber++;
                const number = passageNumber;
                const selected = activeBlock?.id === block.id;
                const isTail = tail?.id === block.id;
                const previous = index > 0 ? snapshot.blocks[index - 1] : null;
                const replyTo = previous?.kind === "prompt" ? previous : null;
                const timestamp =
                  firstText?.id === block.id
                    ? formatTime(initialTime.current, zone)
                    : "";
                const isWriting = editing && !archived;
                if (!isWriting && !block.text) return null;
                if (
                  isWriting &&
                  !selected &&
                  !block.text &&
                  !isTail &&
                  block.kind === "text" &&
                  !(block.revision === 0 && replyTo)
                )
                  return null;
                const label =
                  block.kind === "text"
                    ? "Edit journal passage " + number
                    : block.kind === "prompt"
                      ? "Edit writing question"
                      : "Edit time marker";
                return (
                  <View
                    key={block.id}
                    style={[
                      styles.passage,
                      selected && expandTail && styles.expand,
                    ]}
                  >
                    {timestamp ? (
                      <Text style={styles.timeLabel}>{timestamp}</Text>
                    ) : null}
                    {block.kind === "prompt" ? (
                      <Text style={styles.cardHeading}>WRITING QUESTION</Text>
                    ) : null}
                    {isWriting && selected ? (
                      <JournalTextField
                        key={block.id}
                        block={block}
                        busy={busy}
                        expanded={!!expandTail}
                        placeholder={
                          block.kind === "text"
                            ? replyTo
                              ? "Write a reply…"
                              : firstText
                                ? "Keep writing…"
                                : "Write freely…"
                            : undefined
                        }
                        inputRef={(input) => {
                          if (input) inputs.current.set(block.id, input);
                          else inputs.current.delete(block.id);
                        }}
                        onFocus={() => {
                          focused.current = block.id;
                        }}
                        onSelectionChange={(event) =>
                          selections.current.set(
                            block.id,
                            event.nativeEvent.selection,
                          )
                        }
                        onChangeText={(text) => change(block, text)}
                      />
                    ) : isWriting ? (
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={
                          !block.text && replyTo
                            ? "Write a reply"
                            : !block.text && isTail
                              ? "Keep writing"
                              : label
                        }
                        accessibilityHint={
                          block.text || replyTo?.text || undefined
                        }
                        disabled={busy}
                        onPress={() => activate(block.id)}
                        style={({ pressed }) => [
                          styles.passageAction,
                          pressed && styles.pressed,
                        ]}
                      >
                        <Text
                          style={[
                            styles.prose,
                            !block.text && styles.placeholder,
                          ]}
                        >
                          {block.text ||
                            (replyTo
                              ? "Write a reply…"
                              : block.kind === "prompt"
                                ? "Writing question"
                                : block.kind === "marker"
                                  ? "Time marker"
                                  : "Keep writing…")}
                        </Text>
                      </Pressable>
                    ) : (
                      <Text
                        selectable
                        style={
                          block.kind === "marker"
                            ? styles.timeLabel
                            : styles.prose
                        }
                      >
                        {block.text}
                      </Text>
                    )}
                    {isWriting && selected && block.kind !== "text" ? (
                      <TextAction
                        label={
                          block.kind === "prompt"
                            ? "Remove question"
                            : "Remove time marker"
                        }
                        disabled={busy}
                        onPress={() => setConfirm({ type: "remove", block })}
                      />
                    ) : null}
                  </View>
                );
              })}
              {editing &&
              !archived &&
              tail?.text &&
              activeBlock?.id !== tail.id ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Keep writing"
                  disabled={busy}
                  onPress={() => activate(tail.id)}
                  style={({ pressed }) => [
                    styles.passageAction,
                    pressed && styles.pressed,
                  ]}
                >
                  <Text style={[styles.prose, styles.placeholder]}>
                    Keep writing…
                  </Text>
                </Pressable>
              ) : null}
            </View>
          ) : null}
          {todayEditor ? chart : null}
          {todayEditor ? capacity.visibleError : null}
          {editing && !archived ? (
            <>
              {visibleOffer ? (
                <View style={styles.card}>
                  <Text style={styles.label}>Optional writing question</Text>
                  <Copy>{visibleOffer.text}</Copy>
                  <Action
                    label="Add to journal"
                    disabled={busy}
                    onPress={() => addPrompt(visibleOffer)}
                  />
                  <Action
                    label="Dismiss suggestion"
                    onPress={() => setOffer(null)}
                  />
                </View>
              ) : null}
              {!todayEditor ? (
                <View style={styles.row}>
                  <GuidanceButton
                    label="Quick check-in"
                    disabled={busy}
                    onPress={() => openPanel("quick")}
                  />
                  <GuidanceButton
                    label="Help me write"
                    disabled={busy}
                    onPress={() => openPanel("write")}
                  />
                </View>
              ) : null}
              {!todayEditor ? (
                <View style={styles.options}>
                  <Text style={styles.label}>Next steps</Text>
                  <TextAction
                    label="Create a plan"
                    disabled={busy}
                    onPress={() => leave(openPlan)}
                  />
                  <TextAction
                    label="Find a practice"
                    disabled={busy}
                    onPress={() => leave(findPractice)}
                  />
                </View>
              ) : null}
              {confirm ? (
                <View style={styles.card}>
                  <Copy>Remove this item? Your writing will stay.</Copy>
                  <Action
                    label="Confirm removal"
                    disabled={busy}
                    onPress={() => removeBlock(confirm.block)}
                  />
                  <Action label="Cancel" onPress={() => setConfirm(null)} />
                </View>
              ) : null}
            </>
          ) : null}
        </KeyboardScrollView>
      </View>
      {!panel && !recovery && !actionsOpen ? capacity.notification : null}
      {capacity.overlay}
      {actionsOpen && !recovery ? (
        <View style={styles.actionsOverlay} accessibilityViewIsModal>
          <Pressable
            accessible={false}
            importantForAccessibility="no"
            style={styles.actionsBackdrop}
            onPress={closeActions}
          />
          <ScrollView
            style={styles.actionsSheet}
            contentContainerStyle={styles.actionsSheetContent}
          >
            <Text accessibilityRole="header" style={styles.sheetTitle}>
              Journal actions
            </Text>
            {(
              [
                ["Create a plan", openPlan],
                ["Find a practice", findPractice],
              ] as const
            ).map(([label, action]) => (
              <Pressable
                key={label}
                accessibilityRole="button"
                accessibilityLabel={label}
                accessibilityState={{ disabled: busy }}
                disabled={busy}
                onPress={() => leaveForAction(action)}
                style={({ pressed }) => [
                  styles.sheetAction,
                  pressed && styles.pressed,
                ]}
              >
                <Text style={styles.sheetActionText}>{label}</Text>
              </Pressable>
            ))}
            <TextAction label="Close" disabled={busy} onPress={closeActions} />
          </ScrollView>
        </View>
      ) : null}
      {panel ? (
        <View
          style={[styles.overlay, recovery && styles.hidden]}
          pointerEvents={recovery ? "none" : "auto"}
          accessibilityElementsHidden={recovery}
          importantForAccessibility={recovery ? "no-hide-descendants" : "auto"}
        >
          <JournalGuidancePanel
            mode={panel}
            day={day}
            today={today}
            activeIds={activeIds}
            safety={safety}
            answers={answers}
            initialPracticeId={initialPracticeId}
            busy={busy}
            onClose={closePanel}
            onAnswer={answer}
            onRemoveAnswer={removeAnswer}
            onPrompt={addPrompt}
            onTemplate={addTemplate}
          />
        </View>
      ) : null}
      {recovery ? (
        <View style={styles.overlay}>
          <KeyboardScrollView
            contentContainerStyle={styles.content}
            keyboardShouldPersistTaps="handled"
          >
            <Text accessibilityRole="header" style={styles.title}>
              {failure?.kind === "conflict"
                ? "Review journal changes"
                : "Could not save"}
            </Text>
            <Copy>
              {operationError
                ? "This item is no longer available. Return to the journal and try again."
                : failure?.kind === "conflict"
                  ? "This journal changed elsewhere. Review the saved version before deciding what to keep."
                  : "Your draft is still here. Try saving again, stay here, or discard the local changes."}
            </Copy>
            {operationError ? null : failure?.kind === "conflict" ? (
              <>
                <Text style={styles.label}>Saved version</Text>
                <Copy>
                  {textOf(failureBlock) ||
                    "The item was removed or is unavailable."}
                </Copy>
                {draftBlock ? (
                  <>
                    <Text style={styles.label}>Your draft</Text>
                    <Copy>{textOf(draftBlock)}</Copy>
                  </>
                ) : null}
                {failure.current?.archived ? (
                  <Copy>
                    Restore the archived journal before replacing its content.
                  </Copy>
                ) : (
                  <Action
                    primary
                    label="Keep my draft"
                    disabled={busy}
                    onPress={() => void recover("draft")}
                  />
                )}
                <Action
                  label="Use saved version"
                  disabled={busy}
                  onPress={() => void recover("saved")}
                />
              </>
            ) : (
              <Action
                primary
                label="Retry"
                disabled={busy}
                onPress={() => void recover("retry")}
              />
            )}
            <Action label="Stay" disabled={busy} onPress={stay} />
            {pendingLeave.current ? (
              <Action
                label="Discard unsaved changes and leave"
                disabled={busy}
                onPress={() => {
                  const next = pendingLeave.current;
                  pendingLeave.current = null;
                  editor.discard();
                  setRecovery(false);
                  next?.();
                }}
              />
            ) : null}
          </KeyboardScrollView>
        </View>
      ) : null}
    </SafeAreaFrame>
  );
});

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.canvas },
  mask: { flex: 1, backgroundColor: colors.canvas },
  hidden: { display: "none" },
  overlay: {
    flex: 1,
    backgroundColor: colors.canvas,
  },
  content: {
    padding: spacing.lg,
    paddingBottom: spacing.xl,
    gap: spacing.base,
  },
  header: {
    paddingHorizontal: spacing.lg,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  more: {
    minWidth: 48,
    minHeight: 48,
    alignItems: "center",
    justifyContent: "center",
  },
  moreText: { color: colors.action, fontFamily: fonts.strong, fontSize: 26 },
  dateRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
  },
  tools: {
    flexDirection: "row",
    alignItems: "stretch",
    padding: spacing.xs,
    backgroundColor: colors.mint,
    borderRadius: radius.card,
    borderCurve: "continuous",
  },
  toolsStacked: { flexDirection: "column" },
  toolDivider: {
    width: 1,
    marginVertical: spacing.sm,
    backgroundColor: colors.border,
  },
  toolDividerStacked: {
    height: 1,
    marginHorizontal: spacing.sm,
    backgroundColor: colors.border,
  },
  actionsOverlay: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    justifyContent: "flex-end",
  },
  actionsBackdrop: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: "rgba(23, 60, 56, 0.35)",
  },
  actionsSheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius.card,
    borderTopRightRadius: radius.card,
    maxHeight: "85%",
    flexGrow: 0,
  },
  actionsSheetContent: { padding: spacing.lg, gap: spacing.sm },
  sheetTitle: { color: colors.text, fontFamily: fonts.heading, fontSize: 24 },
  sheetAction: {
    minHeight: 48,
    justifyContent: "center",
    paddingVertical: spacing.sm,
  },
  sheetActionText: {
    color: colors.action,
    fontFamily: fonts.strong,
    fontSize: 16,
  },
  statusBar: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
  },
  statusText: { color: colors.muted, fontFamily: fonts.body, fontSize: 14 },
  title: { fontFamily: fonts.heading, fontSize: 30, color: colors.text },
  date: {
    fontFamily: fonts.strong,
    fontSize: 16,
    color: colors.muted,
    flexShrink: 1,
  },
  label: { fontFamily: fonts.strong, fontSize: 16, color: colors.text },
  row: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  paper: {
    padding: spacing.base,
    gap: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.card,
    borderCurve: "continuous",
    backgroundColor: colors.surface,
  },
  editablePaper: { minHeight: 280 },
  passage: { gap: spacing.xs },
  expand: { flexGrow: 1 },
  passageAction: {
    minHeight: 48,
    justifyContent: "center",
  },
  prose: {
    color: colors.text,
    fontFamily: fonts.body,
    fontSize: 17,
    lineHeight: 26,
    includeFontPadding: false,
  },
  placeholder: { color: colors.muted },
  timeLabel: {
    color: colors.muted,
    fontFamily: fonts.strong,
    fontSize: 14,
  },
  fieldFrame: { minHeight: 32, position: "relative" },
  measurement: { opacity: 0 },
  inlineInput: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    color: colors.text,
    fontFamily: fonts.body,
    fontSize: 17,
    lineHeight: 26,
    includeFontPadding: false,
    padding: 0,
    margin: 0,
    borderWidth: 0,
    textAlignVertical: "top",
  },
  answerCard: {
    padding: spacing.md,
    gap: spacing.sm,
    borderRadius: radius.card,
    borderCurve: "continuous",
    backgroundColor: colors.mint,
  },
  quietAnswer: {
    backgroundColor: colors.canvas,
    borderLeftWidth: 2,
    borderLeftColor: colors.border,
  },
  cardHeading: {
    color: colors.action,
    fontFamily: fonts.strong,
    fontSize: 14,
    letterSpacing: 0.3,
  },
  answerRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
  },
  answerText: {
    color: colors.text,
    fontFamily: fonts.strong,
    fontSize: 17,
    flexShrink: 1,
  },
  inlineAction: {
    minHeight: 48,
    minWidth: 48,
    justifyContent: "center",
    alignItems: "center",
  },
  inlineActionText: {
    color: colors.action,
    fontFamily: fonts.strong,
    fontSize: 16,
    textAlign: "center",
  },
  guidanceButton: {
    flexGrow: 1,
    flexBasis: 140,
    minHeight: 48,
    paddingHorizontal: spacing.base,
    paddingVertical: spacing.sm,
    justifyContent: "center",
    alignItems: "center",
    borderRadius: radius.control,
    borderCurve: "continuous",
    backgroundColor: colors.mint,
  },
  toolButton: { flexGrow: 1, flexBasis: 0, backgroundColor: "transparent" },
  stackedToolButton: { flexGrow: 0, flexBasis: "auto" },
  pressed: { opacity: 0.75 },
  options: {
    gap: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: spacing.base,
  },
  card: {
    padding: spacing.base,
    borderRadius: radius.card,
    borderCurve: "continuous",
    backgroundColor: colors.mint,
    gap: spacing.md,
  },
});
