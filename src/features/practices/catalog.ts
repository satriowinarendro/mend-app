import catalogData from "../../../docs/content/PRACTICES.json";
import { DiscoveryKey } from "./types";

export interface Practice {
  id: string;
  area: string;
  label: string;
  scope: "connection" | "private";
  discoveryGroups: DiscoveryKey[];
  todayReminder: string;
  preview?: { why: string; when: string; response: string };
  checkIn: {
    version: number;
    question: string;
    selection?: "manual_only";
    options: { key: string; label: string }[];
  };
}

export interface Safety {
  contactPaused: boolean;
  fullPaused: boolean;
  rest: boolean;
}

export type SituationKey =
  | "invitation"
  | "workFatigue"
  | "listenFirst"
  | "forgottenPromises"
  | "unevenPlanning";

export const PRACTICES = catalogData as Practice[];
const byId = new Map(PRACTICES.map((practice) => [practice.id, practice]));
const situationMatches: Record<SituationKey, readonly string[]> = {
  invitation: ["decisions.01", "clarity.01", "reliable.02"],
  workFatigue: ["presence.01", "presence.02", "presence.03"],
  listenFirst: ["listen.01", "listen.02", "listen.03"],
  forgottenPromises: ["reliable.01", "reliable.02", "reliable.03"],
  unevenPlanning: ["teamwork.01", "decisions.02", "teamwork.03"],
};

export function getPractice(id: string): Practice | undefined {
  return byId.get(id);
}

export function canBrowsePractice(practice: Practice, safety: Safety): boolean {
  return (
    practice.scope === "private" ||
    !(safety.contactPaused || safety.fullPaused || safety.rest)
  );
}

export function browsePractices(query: string, safety: Safety): Practice[] {
  const search = query.trim().toLocaleLowerCase();
  return PRACTICES.filter(
    (practice) =>
      canBrowsePractice(practice, safety) &&
      (!search || practice.label.toLocaleLowerCase().includes(search)),
  );
}

export function browseGroups(
  query: string,
  safety: Safety,
): Partial<Record<DiscoveryKey, Practice[]>> {
  const groups: Partial<Record<DiscoveryKey, Practice[]>> = {};
  for (const practice of browsePractices(query, safety)) {
    for (const group of practice.discoveryGroups) {
      (groups[group] ??= []).push(practice);
    }
  }
  return groups;
}

export function suggestPractices(
  keys: DiscoveryKey[],
  situations: SituationKey[],
  safety: Safety,
): Practice[] {
  if (safety.fullPaused || safety.rest) return [];
  const result: Practice[] = [];
  const seen = new Set<string>();
  function add(practice: Practice | undefined) {
    if (
      !practice ||
      practice.checkIn.selection === "manual_only" ||
      seen.has(practice.id) ||
      !canBrowsePractice(practice, safety)
    )
      return;
    seen.add(practice.id);
    result.push(practice);
  }
  for (const situation of new Set(situations)) {
    for (const id of situationMatches[situation] ?? []) add(byId.get(id));
  }
  const selected = new Set(keys);
  // Catalog order resolves equal matches consistently.
  const ranked = PRACTICES.map((practice, index) => ({
    practice,
    index,
    matches: practice.discoveryGroups.filter((key) => selected.has(key)).length,
  }))
    .filter((item) => item.matches > 0)
    .sort((a, b) => b.matches - a.matches || a.index - b.index);
  for (const { practice } of ranked) add(practice);
  return result.slice(0, 3);
}
