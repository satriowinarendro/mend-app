import React, {
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { SymbolView } from "expo-symbols";
import {
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
  type ListRenderItemInfo,
} from "react-native";
import { KeyboardFlatList } from "../../components/layout";
import type { NoteListQuery, NotePreview } from "../../features/notes/types";
import { ActionButton, Body, Heading, TextAction } from "../../components/ui";
import { colors, fonts, radius, spacing } from "../../theme";
import {
  emptyNoteFilters,
  NoteChip,
  NoteFilterPanel,
  NoteSearch,
  type NoteFilters,
  type NoteMode,
} from "./NoteControls";
import {
  noteDisplayTitle,
  noteDateFilterLabel,
  noteListRows,
  noteMetadata,
  noteMonthLabel,
  splitNoteMatch,
  type NoteListRow,
} from "./notePresentation";
import { useNotePages } from "./useNotePages";

interface NotesBrowserProps {
  archived?: boolean;
  today: string;
  openNote: (note: NotePreview, matches?: number) => void;
  openArchive?: (search?: string) => void;
  openJournal: (day: string) => void;
  goBack?: () => void;
  initialSearch?: string;
}

const NoteCard = memo(function NoteCard({
  note,
  search,
  highlighted,
  onOpen,
}: {
  note: NotePreview;
  search: string;
  highlighted: boolean;
  onOpen: (note: NotePreview) => void;
}) {
  const [before, match, after] = splitNoteMatch(note.excerpt, search);
  const meta = noteMetadata(note);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[meta, note.title, note.excerpt]
        .filter(Boolean)
        .join(", ")}
      accessibilityHint="Open note"
      onPress={() => onOpen(note)}
      style={({ pressed }) => [
        styles.card,
        highlighted && styles.highlightedCard,
        pressed && styles.pressed,
      ]}
    >
      <View style={styles.cardText}>
        <Text style={[styles.meta, highlighted && styles.highlightedMeta]}>
          {meta.toLocaleUpperCase()}
        </Text>
        {note.title ? <Text style={styles.noteTitle}>{note.title}</Text> : null}
        {note.excerpt ? (
          <Text numberOfLines={2} style={styles.excerpt}>
            {before}
            {match ? <Text style={styles.match}>{match}</Text> : null}
            {after}
          </Text>
        ) : null}
      </View>
      <Chevron />
    </Pressable>
  );
});

function Chevron() {
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <SymbolView
        name={{
          ios: "chevron.right",
          android: "chevron_right",
          web: "chevron_right",
        }}
        size={18}
        tintColor={colors.muted}
      />
    </View>
  );
}

function PinnedNotes({
  pins,
  count,
  openNote,
  viewAll,
}: {
  pins: NotePreview[];
  count: number;
  openNote: (note: NotePreview) => void;
  viewAll: () => void;
}) {
  if (!pins.length) return null;
  return (
    <View style={styles.section}>
      <View style={styles.sectionHeading}>
        <Text accessibilityRole="header" style={styles.sectionTitle}>
          Pinned
        </Text>
        {count > pins.length ? (
          <TextAction label={`View all ${count} ›`} onPress={viewAll} />
        ) : null}
      </View>
      <View style={styles.pins}>
        {pins.map((note, index) => (
          <Pressable
            key={note.id}
            accessibilityRole="button"
            accessibilityLabel={`Pinned, ${noteDisplayTitle(note)}`}
            accessibilityHint="Open note"
            onPress={() => openNote(note)}
            style={({ pressed }) => [
              styles.pinRow,
              index > 0 && styles.pinDivider,
              pressed && styles.pressed,
            ]}
          >
            <View
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
            >
              <SymbolView
                name={{ ios: "pin", android: "push_pin", web: "push_pin" }}
                size={22}
                tintColor={colors.action}
              />
            </View>
            <Text numberOfLines={2} style={styles.pinTitle}>
              {noteDisplayTitle(note)}
            </Text>
            <Chevron />
          </Pressable>
        ))}
      </View>
    </View>
  );
}

export function NotesBrowser({
  archived = false,
  today,
  openNote,
  openArchive,
  openJournal,
  goBack,
  initialSearch = "",
}: NotesBrowserProps) {
  const { width } = useWindowDimensions();
  const list = useRef<FlatList<NoteListRow>>(null);
  const [mode, setMode] = useState<NoteMode>("all");
  const [search, setSearch] = useState(initialSearch);
  const [term, setTerm] = useState(initialSearch.trim());
  const [filters, setFilters] = useState<NoteFilters>(emptyNoteFilters);
  const [filterOpen, setFilterOpen] = useState(false);
  const [lastOpened, setLastOpened] = useState<string>();

  useEffect(() => {
    const timer = setTimeout(() => setTerm(search.trim()), 250);
    return () => clearTimeout(timer);
  }, [search]);

  const query = useMemo<NoteListQuery>(
    () => ({
      filter: archived ? "archive" : mode,
      search: term || undefined,
      from: filters.from || undefined,
      through: filters.through || undefined,
      tag: filters.tag || undefined,
    }),
    [archived, mode, term, filters],
  );

  const hasFilters = !!(filters.from || filters.through || filters.tag);
  const compact = !!term || hasFilters;
  const { pages, failure, loadingMore, loadMore, retry } = useNotePages(
    query,
    compact,
  );
  const first = pages?.[0];
  const last = pages?.at(-1);
  const searching =
    !!term ||
    hasFilters ||
    (!archived && (mode === "pinned" || mode === "linked"));
  const notes = useMemo(
    () => pages?.flatMap((page) => page.items) ?? [],
    [pages],
  );
  const rows = useMemo(
    () => noteListRows(notes, first?.monthCounts ?? {}, !searching),
    [notes, first, searching],
  );
  const shownCount = notes.length + (first?.pins.length ?? 0);
  const openResult = useCallback(
    (note: NotePreview) => {
      if (hasFilters) setLastOpened(note.id);
      openNote(note, searching ? first?.total : undefined);
    },
    [hasFilters, openNote, searching, first?.total],
  );
  const resetScroll = useCallback(() => {
    list.current?.scrollToOffset({ offset: 0, animated: false });
  }, []);
  const selectMode = useCallback(
    (next: NoteMode) => {
      setMode((current) =>
        term && next !== "all" && current === next ? "all" : next,
      );
      setFilterOpen(false);
      resetScroll();
    },
    [resetScroll, term],
  );
  const onSearch = useCallback(
    (value: string) => {
      setSearch(value);
      resetScroll();
    },
    [resetScroll],
  );
  const applyFilters = useCallback(
    (next: NoteFilters) => {
      setFilters(next);
      setFilterOpen(false);
      setLastOpened(undefined);
      resetScroll();
    },
    [resetScroll],
  );

  const renderItem = useCallback(
    ({ item }: ListRenderItemInfo<NoteListRow>) => {
      if (item.kind === "month") {
        return (
          <View style={styles.sectionHeading}>
            <Text accessibilityRole="header" style={styles.sectionTitle}>
              {noteMonthLabel(item.month)}
            </Text>
            {item.count ? (
              <Text style={styles.count}>
                {item.count} {item.count === 1 ? "note" : "notes"}
              </Text>
            ) : null}
          </View>
        );
      }
      return (
        <NoteCard
          note={item.note}
          search={term}
          highlighted={hasFilters && lastOpened === item.note.id}
          onOpen={openResult}
        />
      );
    },
    [openResult, term, hasFilters, lastOpened],
  );

  const header = (
    <View style={styles.header}>
      {archived && goBack ? (
        <TextAction label="‹ All notes" onPress={goBack} />
      ) : null}
      <View style={styles.titleRow}>
        <Heading>{archived ? "Archive" : "Notes"}</Heading>
        {!archived && openArchive ? (
          <TextAction label="Archive ›" onPress={() => openArchive()} />
        ) : null}
      </View>
      <NoteSearch
        value={search}
        onChange={onSearch}
        archived={archived}
        count={
          !archived && mode === "all" && !compact ? first?.total : undefined
        }
      />
      {!hasFilters ? (
        <View style={styles.wrap}>
          {term ? (
            <NoteChip
              label="Filter"
              selected={filterOpen}
              onPress={() => setFilterOpen((open) => !open)}
            />
          ) : null}
          {!archived ? (
            <>
              {!term ? (
                <NoteChip
                  label="All"
                  selected={mode === "all"}
                  onPress={() => selectMode("all")}
                />
              ) : null}
              <NoteChip
                label="Pinned"
                selected={mode === "pinned"}
                onPress={() => selectMode("pinned")}
              />
              <NoteChip
                label="Has a plan"
                selected={mode === "linked"}
                onPress={() => selectMode("linked")}
              />
              {!term ? (
                <NoteChip
                  label="Filter"
                  selected={filterOpen}
                  onPress={() => setFilterOpen((open) => !open)}
                />
              ) : null}
              {!term || mode === "journal" ? (
                <NoteChip
                  label="Journal"
                  selected={mode === "journal"}
                  onPress={() => selectMode("journal")}
                />
              ) : null}
            </>
          ) : null}
          {!term && archived ? (
            <NoteChip
              label="Filter"
              selected={filterOpen || hasFilters}
              onPress={() => setFilterOpen((open) => !open)}
            />
          ) : null}
        </View>
      ) : null}
      {filterOpen ? (
        <NoteFilterPanel
          initial={filters}
          onApply={applyFilters}
          onCancel={() => setFilterOpen(false)}
        />
      ) : null}
      {hasFilters ? (
        <View style={styles.wrap}>
          {filters.tag ? (
            <NoteChip
              label={filters.tag + " ×"}
              accessibilityLabel={`Remove tag filter, ${filters.tag}`}
              selected
              onPress={() => applyFilters({ ...filters, tag: "" })}
            />
          ) : null}
          {filters.from || filters.through ? (
            <NoteChip
              label={noteDateFilterLabel(filters.from, filters.through) + " ×"}
              accessibilityLabel="Remove date filter"
              selected
              onPress={() =>
                applyFilters({ ...filters, from: "", through: "" })
              }
            />
          ) : null}
          <TextAction
            label="Clear"
            onPress={() => applyFilters(emptyNoteFilters)}
          />
        </View>
      ) : null}
      {!archived && mode === "journal" ? (
        <View style={styles.section}>
          <Text accessibilityRole="header" style={styles.sectionTitle}>
            Journal
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Today’s journal"
            onPress={() => openJournal(today)}
            style={({ pressed }) => [styles.card, pressed && styles.pressed]}
          >
            <View style={styles.cardText}>
              <Text style={styles.noteTitle}>Today’s journal</Text>
              <Text style={styles.excerpt}>
                Write or continue today’s entry
              </Text>
            </View>
            <Chevron />
          </Pressable>
        </View>
      ) : null}
      {!searching && mode === "all" && !archived && first ? (
        <PinnedNotes
          pins={first.pins}
          count={first.pinCount}
          openNote={openNote}
          viewAll={() => selectMode("pinned")}
        />
      ) : null}
      {searching && first ? (
        <View style={styles.sectionHeading}>
          <Text accessibilityRole="header" style={styles.sectionTitle}>
            {first.total} {first.total === 1 ? "match" : "matches"}
          </Text>
          {hasFilters ? (
            <TextAction
              label="Filter ›"
              onPress={() => setFilterOpen((open) => !open)}
            />
          ) : (
            <Text style={styles.count}>Newest first</Text>
          )}
        </View>
      ) : null}
      {failure === "refresh" ? (
        <View>
          <Body accessibilityLiveRegion="polite">
            Notes could not be refreshed.
          </Body>
          <TextAction label="Retry" onPress={retry} />
        </View>
      ) : null}
    </View>
  );

  return (
    <KeyboardFlatList
      ref={list}
      contentInsetAdjustmentBehavior="automatic"
      keyboardShouldPersistTaps="handled"
      data={rows}
      keyExtractor={(item) => item.key}
      renderItem={renderItem}
      ListHeaderComponent={header}
      contentContainerStyle={[
        styles.content,
        width > 600 && styles.wideContent,
      ]}
      ItemSeparatorComponent={NoteSeparator}
      ListEmptyComponent={
        !pages && failure !== "load" ? (
          <Body style={styles.empty}>Loading notes…</Body>
        ) : failure === "load" ? (
          <View style={styles.empty}>
            <Body accessibilityLiveRegion="polite">
              Notes could not be loaded.
            </Body>
            <ActionButton label="Retry" onPress={retry} />
          </View>
        ) : first && first.total === 0 ? (
          <Body style={styles.empty}>
            {searching
              ? "No matches. Try a different search or filter."
              : archived
                ? "No archived notes yet."
                : "No notes yet."}
          </Body>
        ) : undefined
      }
      ListFooterComponent={
        searching && !archived && openArchive ? (
          <View style={styles.footer}>
            {failure === "more" ? (
              <>
                <Body accessibilityLiveRegion="polite">
                  More notes could not be loaded.
                </Body>
                <TextAction label="Retry" onPress={loadMore} />
              </>
            ) : last?.nextCursor ? (
              <TextAction
                label={
                  loadingMore
                    ? "Loading more…"
                    : `Show ${Math.min(30, Math.max(0, (first?.total ?? 0) - shownCount))} more matches`
                }
                disabled={loadingMore}
                onPress={loadMore}
              />
            ) : null}
            {hasFilters ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Search archived notes"
                onPress={() => openArchive(search.trim())}
                style={({ pressed }) => [
                  styles.archiveSearch,
                  pressed && styles.pressed,
                ]}
              >
                <View
                  accessibilityElementsHidden
                  importantForAccessibility="no-hide-descendants"
                >
                  <SymbolView
                    name={{
                      ios: "magnifyingglass",
                      android: "search",
                      web: "search",
                    }}
                    size={22}
                    tintColor={colors.muted}
                  />
                </View>
                <Text style={styles.archiveSearchText}>
                  Search archived notes
                </Text>
              </Pressable>
            ) : null}
          </View>
        ) : failure === "more" ? (
          <View style={styles.footer}>
            <Body accessibilityLiveRegion="polite">
              More notes could not be loaded.
            </Body>
            <TextAction label="Retry" onPress={loadMore} />
          </View>
        ) : last?.nextCursor ? (
          <View style={styles.footer}>
            {loadingMore ? (
              <Body>Loading more…</Body>
            ) : (
              <TextAction
                label={
                  searching
                    ? `Show ${Math.max(0, (first?.total ?? 0) - shownCount)} more matches`
                    : "Show more notes"
                }
                onPress={loadMore}
              />
            )}
          </View>
        ) : undefined
      }
    />
  );
}

function NoteSeparator() {
  return <View style={styles.separator} />;
}

const styles = StyleSheet.create({
  content: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.base,
    paddingBottom: spacing.xl,
    width: "100%",
    maxWidth: 760,
    alignSelf: "center",
  },
  wideContent: { paddingHorizontal: spacing.xl },
  header: { gap: spacing.sm, marginBottom: spacing.sm },
  titleRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    flexWrap: "wrap",
  },
  wrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    columnGap: spacing.sm,
    rowGap: spacing.xs,
  },
  section: { gap: spacing.sm },
  sectionHeading: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    flexWrap: "wrap",
    gap: spacing.sm,
    marginTop: spacing.sm,
  },
  sectionTitle: { fontFamily: fonts.strong, color: colors.text, fontSize: 20 },
  count: { fontFamily: fonts.strong, color: colors.action, fontSize: 15 },
  pins: {
    backgroundColor: colors.mint,
    borderRadius: radius.card,
    borderCurve: "continuous",
    paddingHorizontal: spacing.base,
  },
  pinRow: {
    minHeight: 52,
    paddingVertical: spacing.sm,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
  },
  pinDivider: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  pinTitle: {
    flex: 1,
    fontFamily: fonts.strong,
    fontSize: 16,
    color: colors.text,
  },
  card: {
    minHeight: 72,
    padding: spacing.base,
    borderRadius: radius.card,
    borderCurve: "continuous",
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
  },
  cardText: { flex: 1, minWidth: 0, gap: spacing.xs },
  highlightedCard: { backgroundColor: colors.mint },
  highlightedMeta: { color: colors.action },
  meta: { fontFamily: fonts.strong, color: colors.muted, fontSize: 12 },
  noteTitle: { fontFamily: fonts.strong, color: colors.text, fontSize: 17 },
  excerpt: {
    fontFamily: fonts.body,
    color: colors.muted,
    fontSize: 16,
    lineHeight: 23,
  },
  match: { fontFamily: fonts.strong, color: colors.action },
  pressed: { opacity: 0.7 },
  separator: { height: spacing.sm },
  footer: { marginTop: spacing.base, alignItems: "center", gap: spacing.sm },
  archiveSearch: {
    alignSelf: "stretch",
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingHorizontal: spacing.sm,
  },
  archiveSearchText: {
    fontFamily: fonts.strong,
    color: colors.action,
    fontSize: 16,
    flexShrink: 1,
  },
  empty: { paddingVertical: spacing.base, gap: spacing.md },
});
