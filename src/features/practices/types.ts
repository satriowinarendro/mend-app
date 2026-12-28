export const DISCOVERY_KEYS = [
  "trust",
  "connection",
  "communication",
  "consistency",
  "teamwork",
  "strengthen",
] as const;

export type DiscoveryKey = (typeof DISCOVERY_KEYS)[number];
export type PauseScope = "contact" | "full";
export type DayType = "office" | "home";

export interface PracticeContext {
  reason?: string;
  behavior?: string;
  cue?: string;
  response?: string;
}

export interface Pause {
  scope: PauseScope;
  startedAt: number;
  endsAt: number | null;
}

export interface DayChoice {
  day: string;
  dayType: DayType | null;
  rest: boolean;
}

export interface M1State {
  calendarDay: string;
  setupComplete: boolean;
  discovery: DiscoveryKey[];
  activeIds: string[];
  savedIds: string[];
  contexts: Record<string, PracticeContext>;
  pauses: Partial<Record<PauseScope, Pause>>;
  dayChoice: DayChoice | null;
}

export type M1Command =
  | { type: "completeSetup" }
  | { type: "setDiscovery"; keys: DiscoveryKey[] }
  | {
      type: "setPractices";
      ids: string[];
      confirmed: boolean;
      expectedActiveIds: string[];
      discovery?: DiscoveryKey[];
    }
  | { type: "saveForLater"; id: string }
  | { type: "setPracticeContext"; id: string; context: PracticeContext }
  | { type: "setPause"; scope: PauseScope; endsAt: number | null }
  | { type: "endPause"; scope: PauseScope }
  | {
      type: "setDayChoice";
      day: string;
      dayType: DayType | null;
      rest: boolean;
    };
