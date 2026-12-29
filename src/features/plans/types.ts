export interface PlanDraft {
  title: string;
  day: string | null;
  time: number | null;
  /** Local weekdays, Sunday = 0. Empty means a one-time plan. */
  weekdays: number[];
  promise: boolean;
  /** Explicit catalog link. Omitted or null means no practice is linked. */
  practiceId?: string | null;
  /** Legacy absolute local time, in minutes after midnight. */
  reminderTime: number | null;
  /** Elapsed minutes before the due instant. Zero means at the due time. */
  reminderOffsetMinutes?: number;
}

export type PlanOutcome = "kept" | "changed" | "missed" | "cancelled";

export interface PlanItem extends PlanDraft {
  planId: string;
  /** Stable repository order assigned when the plan was created. */
  creationOrder: number;
  /** Opaque occurrence identifier. It survives moves. */
  ref: string;
  /** Original local series slot, or null for an undated one-time plan. */
  sourceDay: string | null;
  revision: number;
  outcome: PlanOutcome | null;
  /** A recurring deadline falls in a local daylight-saving gap. */
  timeNeedsReview?: boolean;
  /** Explicit one-time deadline, captured in the zone where it was set. */
  fixedInstant?: number;
  fixedZone?: string;
  /** Imported reminder choices require an explicit local review. */
  reminderReviewRequired?: boolean;
  /** An explicit snooze changes the alert only, never the deadline. */
  reminderSnoozeInstant?: number;
}

export interface TodayPlans {
  items: PlanItem[];
  earlierOpen: PlanItem[];
  /** More bounded promise catch-up batches remain. Read again to continue. */
  catchUpPending?: boolean;
}

export interface PlanDay {
  items: PlanItem[];
  later: PlanItem[];
  earlierOpen: PlanItem[];
  routines: PlanItem[];
  /** More bounded promise catch-up batches remain. Read again to continue. */
  catchUpPending?: boolean;
}
