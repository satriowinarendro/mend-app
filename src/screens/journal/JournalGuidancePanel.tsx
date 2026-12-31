import React, { useState } from "react";
import {
  Pressable,
  StyleSheet,
  Text,
  View,
  type ListRenderItem,
} from "react-native";
import {
  FormTextInput as TextInput,
  KeyboardFlatList,
} from "../../components/layout";
import { TextAction } from "../../components/ui";
import { groupLabels } from "../M1Shared";
import {
  canBrowsePractice,
  getPractice,
  type Safety,
} from "../../features/practices/catalog";
import {
  DISCOVERY_KEYS,
  type DiscoveryKey,
} from "../../features/practices/types";
import {
  answerLabelForDay,
  answerSnapshot,
  getWritePreview,
  groupQuickPractices,
  matchesCurrentAnswer,
  promptById,
  quickPractices,
  searchQuickPractices,
  searchWritingPrompts,
  templatePrompts,
  WRITING_TEMPLATES,
  WRITING_TOPICS,
  type AnswerBlock,
  type WritingTemplate,
} from "../../features/journal/guidance";
import type {
  JournalAnswerSnapshot,
  JournalPrompt,
} from "../../features/journal/types";
import { colors, fonts, radius, spacing } from "../../theme";

export interface JournalGuidancePanelProps {
  mode: "quick" | "write";
  day: string;
  today: string;
  activeIds: string[];
  safety: Safety;
  answers: AnswerBlock[];
  initialPracticeId?: string;
  busy?: boolean;
  error?: string;
  onRetry?: () => void;
  onClose: () => void;
  onAnswer: (answer: JournalAnswerSnapshot) => void;
  onRemoveAnswer: (practiceId: string) => void;
  onPrompt: (prompt: JournalPrompt) => void;
  onTemplate: (prompts: JournalPrompt[]) => void;
}

type Page =
  | "quick"
  | "practices"
  | "question"
  | "write"
  | "topics"
  | "prompt"
  | "templates"
  | "template";

interface Row {
  id: string;
  label: string;
  detail?: string;
  heading?: boolean;
  selected?: boolean;
  checkbox?: boolean;
  radio?: boolean;
  onPress?: () => void;
}

function GuidanceAction({
  label,
  detail,
  onPress,
  primary = false,
  selected = false,
  checkbox = false,
  radio = false,
  disabled = false,
}: {
  label: string;
  detail?: string;
  onPress: () => void;
  primary?: boolean;
  selected?: boolean;
  checkbox?: boolean;
  radio?: boolean;
  disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole={checkbox ? "checkbox" : radio ? "radio" : "button"}
      accessibilityLabel={detail ? `${label}, ${detail}` : label}
      accessibilityState={
        checkbox || radio
          ? { checked: selected, disabled }
          : { selected, disabled }
      }
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.action,
        primary && styles.primary,
        selected && !primary && styles.selected,
        pressed && styles.pressed,
        disabled && styles.disabled,
      ]}
    >
      <Text style={[styles.actionText, primary && styles.primaryText]}>
        {checkbox
          ? selected
            ? "✓  "
            : "□  "
          : radio
            ? selected
              ? "●  "
              : "○  "
            : ""}
        {label}
      </Text>
      {detail ? <Text style={styles.detail}>{detail}</Text> : null}
    </Pressable>
  );
}

const renderRow: ListRenderItem<Row> = ({ item }) =>
  item.heading ? (
    <Text accessibilityRole="header" style={styles.sectionTitle}>
      {item.label}
    </Text>
  ) : (
    <GuidanceAction
      label={item.label}
      detail={item.detail}
      onPress={item.onPress ?? (() => undefined)}
      selected={item.selected}
      checkbox={item.checkbox}
      radio={item.radio}
    />
  );

function rowKey(item: Row) {
  return item.id;
}

function RowSeparator() {
  return <View style={styles.separator} />;
}

export function JournalGuidancePanel({
  mode,
  day,
  today,
  activeIds,
  safety,
  answers,
  initialPracticeId,
  busy = false,
  error,
  onRetry,
  onClose,
  onAnswer,
  onRemoveAnswer,
  onPrompt,
  onTemplate,
}: JournalGuidancePanelProps) {
  const [page, setPage] = useState<Page>(() =>
    mode === "write"
      ? "write"
      : initialPracticeId
        ? "question"
        : quickPractices(activeIds, safety).length
          ? "quick"
          : "practices",
  );
  const [practiceId, setPracticeId] = useState(initialPracticeId ?? "");
  const [questionFrom, setQuestionFrom] = useState<Page>(
    initialPracticeId ? "quick" : "practices",
  );
  const [choice, setChoice] = useState<string | null>(null);
  const [replacing, setReplacing] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [practiceQuery, setPracticeQuery] = useState("");
  const [group, setGroup] = useState<DiscoveryKey | undefined>();
  const [writingQuery, setWritingQuery] = useState("");
  const [topic, setTopic] = useState<string | undefined>();
  const [promptId, setPromptId] = useState("");
  const [promptFrom, setPromptFrom] = useState<Page>("topics");
  const [templateId, setTemplateId] = useState("");
  const [includedLines, setIncludedLines] = useState<number[]>([]);
  const [previousPreviewId, setPreviousPreviewId] = useState<
    string | undefined
  >();

  const practice = getPractice(practiceId);
  const saved = answers.find((block) => block.answer.practiceId === practiceId);
  const browsable = !!practice && canBrowsePractice(practice, safety);
  const compatible = !!(
    saved &&
    practice &&
    matchesCurrentAnswer(saved.answer, practice, day, today)
  );
  // A pause must not surface a new contact question. An existing compatible
  // observation can still be deliberately corrected or removed.
  const available = browsable || (compatible && !!saved);
  const historical = !!saved && !compatible && !replacing;
  const selectedKey =
    choice ?? (compatible && !replacing ? saved?.answer.answerKey : null);
  const selectedPrompt = promptById(promptId);
  const template = WRITING_TEMPLATES.find((item) => item.id === templateId);
  const preview = getWritePreview(day, activeIds, safety, previousPreviewId);

  function openQuestion(id: string, from: Page) {
    setPracticeId(id);
    setQuestionFrom(from);
    setChoice(null);
    setReplacing(false);
    setConfirmRemove(false);
    setPage("question");
  }

  function openPractices() {
    setGroup(undefined);
    setPracticeQuery("");
    setPage("practices");
  }

  function openPrompt(id: string) {
    setPromptId(id);
    setPromptFrom("topics");
    setPage("prompt");
  }

  function goBack() {
    switch (page) {
      case "question":
        if (replacing) {
          setReplacing(false);
          setChoice(null);
        } else if (initialPracticeId && practiceId === initialPracticeId) {
          onClose();
        } else {
          setPage(questionFrom);
        }
        break;
      case "practices":
        if (group) {
          setGroup(undefined);
          setPracticeQuery("");
        } else if (quickPractices(activeIds, safety).length) setPage("quick");
        else onClose();
        break;
      case "prompt":
        setPage(promptFrom);
        break;
      case "template":
        setPage("templates");
        break;
      case "topics":
      case "templates":
        setPage("write");
        break;
      default:
        onClose();
    }
  }

  function saveAnswer() {
    if (!practice || !selectedKey || !available || busy) return;
    const answer = answerSnapshot(practice, selectedKey, day, today);
    if (answer) onAnswer(answer);
  }

  const rows: Row[] = [];
  const header: React.ReactNode[] = [];
  const footer: React.ReactNode[] = [];
  const addHeader = (key: string, content: React.ReactNode) =>
    header.push(
      <View key={key} style={styles.headerPart}>
        {content}
      </View>,
    );
  const addFooter = (key: string, content: React.ReactNode) =>
    footer.push(
      <View key={key} style={styles.headerPart}>
        {content}
      </View>,
    );
  const copy = (text: string) => <Text style={styles.copy}>{text}</Text>;
  const title = (text: string) => (
    <Text accessibilityRole="header" style={styles.title}>
      {text}
    </Text>
  );
  const action = (
    label: string,
    onPress: () => void,
    primary = false,
    disabled = false,
  ) => (
    <GuidanceAction
      label={label}
      onPress={onPress}
      primary={primary}
      disabled={disabled}
    />
  );

  if (page === "quick") {
    addHeader("title", title("Quick check-in"));
    addHeader(
      "copy",
      copy(
        "Choose a practice to save an optional answer to this journal and My week.",
      ),
    );
    for (const item of quickPractices(activeIds, safety)) {
      const isMain = item.id === activeIds[0];
      const exists = answers.some(
        (block) => block.answer.practiceId === item.id,
      );
      rows.push({
        id: item.id,
        label: item.label,
        detail: `${isMain ? "Main practice" : "Also practicing"} · ${exists ? "Edit" : "Check in"}`,
        onPress: () => openQuestion(item.id, "quick"),
      });
    }
    rows.push({
      id: "browse",
      label: "Browse all practices",
      onPress: openPractices,
    });
  } else if (page === "practices") {
    addHeader("title", title(group ? groupLabels[group] : "Browse practices"));
    addHeader(
      "search",
      <TextInput
        accessibilityLabel="Search practice labels and questions"
        placeholder="Search practices or questions"
        placeholderTextColor={colors.muted}
        value={practiceQuery}
        onChangeText={setPracticeQuery}
        style={styles.input}
      />,
    );
    if (group)
      addHeader(
        "all",
        action("All practice groups", () => {
          setGroup(undefined);
          setPracticeQuery("");
        }),
      );
    const results = searchQuickPractices(practiceQuery, safety, group);
    if (!group && !practiceQuery.trim()) {
      for (const key of DISCOVERY_KEYS) {
        if (searchQuickPractices("", safety, key).length)
          rows.push({
            id: key,
            label: groupLabels[key],
            onPress: () => {
              setGroup(key);
              setPracticeQuery("");
            },
          });
      }
    } else {
      const groups = group
        ? [{ key: group, practices: results }]
        : groupQuickPractices(results);
      for (const section of groups) {
        if (!section.practices.length) continue;
        if (!group)
          rows.push({
            id: `heading-${section.key}`,
            label: groupLabels[section.key],
            heading: true,
          });
        for (const item of section.practices) {
          const exists = answers.some(
            (block) => block.answer.practiceId === item.id,
          );
          rows.push({
            id: item.id,
            label: `${item.label}${exists ? " · Edit" : ""}`,
            onPress: () => openQuestion(item.id, "practices"),
          });
        }
      }
    }
    if (!rows.length) {
      addHeader("empty", copy("No matching practices."));
      if (practiceQuery)
        addHeader(
          "clear",
          action("Clear search", () => setPracticeQuery("")),
        );
    }
  } else if (page === "question") {
    addHeader("title", title("Practice check-in"));
    if (historical && saved) {
      addHeader(
        "saved",
        <>
          {copy(saved.answer.practiceLabel ?? saved.answer.practiceId)}
          {copy(saved.answer.question)}
          {copy(`Saved answer · ${saved.answer.answerLabel}`)}
          {browsable &&
            action("Replace using the current question", () => {
              setReplacing(true);
              setChoice(null);
            })}
        </>,
      );
    } else if (practice && available) {
      addHeader(
        "question",
        <>
          {copy(practice.label)}
          {copy(practice.checkIn.question)}
          {copy("This answer is saved in the journal and appears in My week.")}
        </>,
      );
      for (const option of practice.checkIn.options) {
        rows.push({
          id: option.key,
          label: answerLabelForDay(option.key, option.label, day, today),
          selected: selectedKey === option.key,
          radio: true,
          onPress: () => setChoice(option.key),
        });
      }
      addFooter(
        "save",
        action(
          saved ? "Save updated answer" : "Save answer",
          saveAnswer,
          true,
          busy ||
            !selectedKey ||
            (!!compatible &&
              !replacing &&
              selectedKey === saved?.answer.answerKey),
        ),
      );
    } else {
      addHeader(
        "unavailable",
        copy("This practice is unavailable during the current pause."),
      );
    }
    if (saved) {
      addFooter(
        "remove",
        confirmRemove ? (
          <>
            {copy("Remove this saved answer? Your writing will stay.")}
            {action(
              "Confirm removal",
              () => onRemoveAnswer(practiceId),
              false,
              busy,
            )}
            {action("Cancel removal", () => setConfirmRemove(false))}
          </>
        ) : (
          action("Remove answer", () => setConfirmRemove(true), false, busy)
        ),
      );
    }
    addFooter("skip", action("Skip", onClose));
  } else if (page === "write") {
    addHeader("title", title("Help me write"));
    addHeader(
      "preview",
      <View style={styles.previewCard}>
        {copy(preview.text)}
        <View style={styles.actionRow}>
          {action("Add to journal", () => onPrompt(preview), true, busy)}
          <TextAction
            label="Another"
            disabled={busy}
            onPress={() => setPreviousPreviewId(preview.id)}
          />
        </View>
      </View>,
    );
    addHeader(
      "browse",
      action("Browse questions", () => {
        setTopic(undefined);
        setWritingQuery("");
        setPage("topics");
      }),
    );
    addHeader(
      "templates",
      action("Guided writing", () => setPage("templates")),
    );
  } else if (page === "topics") {
    addHeader("title", title(topic ?? "Writing topics"));
    addHeader(
      "search",
      <TextInput
        accessibilityLabel="Search writing questions"
        placeholder="Search questions or topics"
        placeholderTextColor={colors.muted}
        value={writingQuery}
        onChangeText={setWritingQuery}
        style={styles.input}
      />,
    );
    if (topic)
      addHeader(
        "all",
        action("All writing topics", () => {
          setTopic(undefined);
          setWritingQuery("");
        }),
      );
    if (!topic && !writingQuery.trim()) {
      for (const item of WRITING_TOPICS) {
        rows.push({
          id: item,
          label: item,
          onPress: () => {
            setTopic(item);
            setWritingQuery("");
          },
        });
      }
    } else {
      const results = searchWritingPrompts(writingQuery, topic);
      for (const item of results) {
        rows.push({
          id: item.id,
          label: item.text,
          onPress: () => openPrompt(item.id),
        });
      }
      if (!results.length) {
        addHeader("empty", copy("No matching questions."));
        if (writingQuery)
          addHeader(
            "clear",
            action("Clear search", () => setWritingQuery("")),
          );
      }
    }
  } else if (page === "prompt") {
    addHeader("title", title("Preview question"));
    if (selectedPrompt) {
      addHeader("preview", copy(selectedPrompt.text));
      addHeader(
        "add",
        action("Add to journal", () => onPrompt(selectedPrompt), true, busy),
      );
    }
  } else if (page === "templates") {
    addHeader("title", title("Guided writing"));
    addHeader(
      "copy",
      copy("Choose a template to preview. Every question is optional."),
    );
    for (const item of WRITING_TEMPLATES) {
      rows.push({
        id: item.id,
        label: item.name,
        onPress: () => {
          setTemplateId(item.id);
          setIncludedLines(item.prompts.map((_, index) => index));
          setPage("template");
        },
      });
    }
  } else if (page === "template" && template) {
    addHeader("title", title(template.name));
    addHeader(
      "copy",
      copy("Choose which questions to add. You can skip or edit any line."),
    );
    for (const [index, item] of templatePrompts(template).entries()) {
      rows.push({
        id: item.id,
        label: item.text,
        checkbox: true,
        selected: includedLines.includes(index),
        onPress: () =>
          setIncludedLines((current) =>
            current.includes(index)
              ? current.filter((line) => line !== index)
              : [...current, index],
          ),
      });
    }
    addFooter(
      "add",
      action(
        "Add selected questions",
        () => {
          const prompts = templatePrompts(template as WritingTemplate).filter(
            (_, index) => includedLines.includes(index),
          );
          if (prompts.length) onTemplate(prompts);
        },
        true,
        busy || includedLines.length === 0,
      ),
    );
  }

  const rootPage =
    (mode === "write" && page === "write") ||
    (mode === "quick" &&
      ((page === "quick" && !initialPracticeId) ||
        (page === "practices" &&
          !group &&
          !quickPractices(activeIds, safety).length) ||
        (page === "question" &&
          !!initialPracticeId &&
          practiceId === initialPracticeId)));

  return (
    <View style={styles.panel}>
      <View style={[styles.navigation, !rootPage && styles.between]}>
        {!rootPage ? <GuidanceAction label="Back" onPress={goBack} /> : null}
        <GuidanceAction label="Close" onPress={onClose} />
      </View>
      <KeyboardFlatList
        key={page}
        data={rows}
        keyExtractor={rowKey}
        renderItem={renderRow}
        ItemSeparatorComponent={RowSeparator}
        ListHeaderComponent={
          <>
            {error ? (
              <View style={styles.headerPart}>
                <Text
                  accessibilityRole="alert"
                  accessibilityLiveRegion="polite"
                  style={styles.copy}
                >
                  {error}
                </Text>
                {onRetry && action("Retry", onRetry, true, busy)}
              </View>
            ) : null}
            {header}
          </>
        }
        ListFooterComponent={<>{footer}</>}
        keyboardShouldPersistTaps="handled"
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.content}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { flex: 1, backgroundColor: colors.canvas },
  navigation: {
    flexDirection: "row",
    justifyContent: "flex-end",
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
  },
  between: { justifyContent: "space-between" },
  separator: { height: spacing.sm },
  content: { padding: spacing.lg, paddingBottom: spacing.xl, gap: spacing.md },
  headerPart: { gap: spacing.md, marginBottom: spacing.md },
  previewCard: {
    backgroundColor: colors.mint,
    borderRadius: radius.card,
    borderCurve: "continuous",
    padding: spacing.base,
    gap: spacing.md,
  },
  actionRow: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  title: { fontFamily: fonts.heading, fontSize: 28, color: colors.text },
  sectionTitle: { fontFamily: fonts.strong, fontSize: 20, color: colors.text },
  copy: {
    fontFamily: fonts.body,
    fontSize: 16,
    lineHeight: 24,
    color: colors.text,
  },
  action: {
    minHeight: 48,
    flexShrink: 1,
    justifyContent: "center",
    paddingHorizontal: spacing.base,
    paddingVertical: spacing.md,
    borderRadius: radius.control,
    borderWidth: 1,
    borderColor: colors.border,
  },
  actionText: { fontFamily: fonts.strong, fontSize: 16, color: colors.text },
  detail: { fontFamily: fonts.body, fontSize: 14, color: colors.muted },
  primary: { backgroundColor: colors.action, borderColor: colors.action },
  primaryText: { color: colors.onAction },
  selected: { backgroundColor: colors.mint, borderColor: colors.action },
  pressed: { opacity: 0.75 },
  disabled: { opacity: 0.55 },
  input: {
    minHeight: 48,
    borderRadius: radius.control,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.base,
    fontFamily: fonts.body,
    fontSize: 16,
    color: colors.text,
    backgroundColor: colors.surface,
  },
});
