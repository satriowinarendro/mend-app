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
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type TextInputInstance,
  type TextInputSelectionChangeEvent,
} from "react-native";
import { Action, Copy } from "../M1Shared";
import { TextAction } from "../../components/ui";
import { colors, fonts, radius, spacing } from "../../theme";
import { localClock } from "../../features/today/rules";
import type { Safety } from "../../features/practices/catalog";
import { JournalEditor } from "../../features/journal/editor";
import {
  getJournalOffer,
  type AnswerBlock,
} from "../../features/journal/guidance";
import type {
  JournalAnswerSnapshot,
  JournalBlock,
  JournalCommand,
  JournalDay,
  JournalNeighbors,
  JournalPrompt,
} from "../../features/journal/types";
import { JournalGuidancePanel } from "./JournalGuidancePanel";

export interface JournalScreenProps {
  day: string;
  today: string;
  zone: string;
  entry: JournalDay | null;
  neighbors: JournalNeighbors;
  activeIds: string[];
  safety: Safety;
  applyCommand: (command: JournalCommand) => Promise<JournalDay | null>;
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
  const [editing, setEditing] = useState(
    () => day === today && !entry?.archived,
  );
  const [panel, setPanel] = useState<Panel>(null);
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
      void editor.flush().then((ok) => {
        operation.current = false;
        setBusy(false);
        if (!ok) {
          setRecovery(true);
          return;
        }
        const next = pendingLeave.current;
        pendingLeave.current = null;
        next?.();
      });
    },
    [editor],
  );

  useImperativeHandle(
    ref,
    () => ({
      requestLeave: (continuation) => {
        if (panel) {
          closePanel();
          return;
        }
        if (recovery) return;
        leave(continuation);
      },
      flush: editor.flush,
      discard: editor.discard,
      hasUnsaved: editor.hasUnsaved,
    }),
    [editor, leave, panel, recovery],
  );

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
    }
  }

  useEffect(() => {
    const id = focusNext.current;
    if (!id || panel || masked) return;
    focusNext.current = null;
    requestAnimationFrame(() => inputs.current.get(id)?.focus());
  }, [snapshot, panel, masked]);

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
      if (reply?.kind === "text") focusNext.current = reply.id;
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

  if (masked)
    return <View style={styles.mask} accessibilityLabel="Journal hidden" />;

  return (
    <View style={styles.root}>
      <View
        style={[styles.root, (panel || recovery) && styles.hidden]}
        pointerEvents={panel || recovery ? "none" : "auto"}
        accessibilityElementsHidden={!!panel || recovery}
        importantForAccessibility={
          panel || recovery ? "no-hide-descendants" : "auto"
        }
      >
        <View style={styles.statusBar}>
          <Text accessibilityLiveRegion="polite" style={styles.statusText}>
            {snapshot.status === "saving"
              ? "Saving…"
              : snapshot.status === "dirty"
                ? "Unsaved changes"
                : snapshot.status === "failed" || snapshot.status === "conflict"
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
        <ScrollView
          style={styles.root}
          contentContainerStyle={styles.content}
          contentInsetAdjustmentBehavior="automatic"
          keyboardShouldPersistTaps="handled"
        >
          <Text accessibilityRole="header" style={styles.title}>
            {day === today ? "Today’s journal" : "Daily journal"}
          </Text>
          <Text style={styles.date}>{formatDay(day)}</Text>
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
          {snapshot.blocks.map((block) => {
            if (block.kind === "answer")
              return (
                <View key={block.id} style={styles.card}>
                  <Text style={styles.label}>
                    {block.answer.practiceLabel ?? block.answer.practiceId}
                  </Text>
                  <Copy>{block.answer.question}</Copy>
                  <Copy>{block.answer.answerLabel}</Copy>
                  {editing && !archived ? (
                    <Action
                      label="Edit answer"
                      onPress={() =>
                        openPanel("quick", block.answer.practiceId)
                      }
                    />
                  ) : null}
                </View>
              );
            if (!editing || archived)
              return block.text ? (
                <View
                  key={block.id}
                  style={block.kind === "prompt" ? styles.card : undefined}
                >
                  <Copy>{block.text}</Copy>
                </View>
              ) : null;
            return (
              <View key={block.id} style={styles.field}>
                {block.kind !== "text" ? (
                  <Text style={styles.label}>
                    {block.kind === "prompt"
                      ? "Writing question"
                      : "Time marker"}
                  </Text>
                ) : null}
                <TextInput
                  ref={(input) => {
                    if (input) inputs.current.set(block.id, input);
                    else inputs.current.delete(block.id);
                  }}
                  accessibilityLabel={
                    block.kind === "text"
                      ? "Journal writing"
                      : block.kind === "prompt"
                        ? "Edit writing question"
                        : "Edit time marker"
                  }
                  multiline={block.kind !== "marker"}
                  placeholder={
                    block.kind === "text" ? "Write freely…" : undefined
                  }
                  placeholderTextColor={colors.muted}
                  value={block.text}
                  editable={!busy}
                  onFocus={() => {
                    focused.current = block.id;
                  }}
                  onBlur={() => {
                    if (focused.current === block.id) focused.current = null;
                  }}
                  onSelectionChange={(event: TextInputSelectionChangeEvent) => {
                    selections.current.set(
                      block.id,
                      event.nativeEvent.selection,
                    );
                  }}
                  onChangeText={(text) => change(block, text)}
                  style={[
                    styles.input,
                    block.kind !== "marker" && styles.multiline,
                    block.kind === "text" &&
                      block.revision === 0 &&
                      styles.blankInput,
                  ]}
                />
                {block.kind !== "text" ? (
                  <Action
                    label={
                      block.kind === "prompt"
                        ? "Remove question"
                        : "Remove time marker"
                    }
                    onPress={() => setConfirm({ type: "remove", block })}
                  />
                ) : null}
              </View>
            );
          })}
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
              <View style={styles.row}>
                <Action
                  label="Quick check-in"
                  disabled={busy}
                  onPress={() => openPanel("quick")}
                />
                <Action
                  label="Help me write"
                  disabled={busy}
                  onPress={() => openPanel("write")}
                />
              </View>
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
        </ScrollView>
      </View>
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
          <ScrollView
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
          </ScrollView>
        </View>
      ) : null}
    </View>
  );
});

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.canvas },
  mask: { flex: 1, backgroundColor: colors.canvas },
  hidden: { display: "none" },
  overlay: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: colors.canvas,
  },
  content: {
    padding: spacing.lg,
    paddingBottom: spacing.xl,
    gap: spacing.base,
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
  date: { fontFamily: fonts.strong, fontSize: 16, color: colors.muted },
  label: { fontFamily: fonts.strong, fontSize: 16, color: colors.text },
  row: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  field: { gap: spacing.sm },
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
  input: {
    minHeight: 48,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.control,
    borderCurve: "continuous",
    paddingHorizontal: spacing.base,
    paddingVertical: spacing.md,
    color: colors.text,
    backgroundColor: colors.surface,
    fontFamily: fonts.body,
    fontSize: 16,
  },
  multiline: { minHeight: 104, textAlignVertical: "top" },
  blankInput: { minHeight: 168 },
});
