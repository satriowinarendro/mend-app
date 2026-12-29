import type { PlanOutcome } from "../plans/types";

export interface ReviewAnswer {
  day: string;
  noteId: string;
  blockId: string;
  archived: boolean;
  practiceId: string;
  practiceLabel: string;
  questionVersion: number;
  question: string;
  answerKey: string;
  answerLabel: string;
}

export interface ReviewPlan {
  ref: string;
  planId: string;
  practiceId: string;
  day: string;
  title: string;
  outcome: PlanOutcome | null;
}

export type ImpressionMode = "standalone" | "comparison";
export type ImpressionKey =
  | "manageable"
  | "mixed"
  | "hard"
  | "unsure"
  | "easier"
  | "same"
  | "harder"
  | "too_soon";

export const IMPRESSION_OPTIONS = {
  standalone: [
    { key: "manageable", label: "Manageable" },
    { key: "mixed", label: "Mixed" },
    { key: "hard", label: "Hard" },
    { key: "unsure", label: "Unsure" },
  ],
  comparison: [
    { key: "easier", label: "Easier" },
    { key: "same", label: "About the same" },
    { key: "harder", label: "Harder" },
    { key: "too_soon", label: "Too soon to tell" },
  ],
} as const;

export const IMPRESSION_QUESTIONS: Record<ImpressionMode, string> = {
  standalone: "How did this week feel?",
  comparison: "Compared with last week, how did this practice feel this week?",
};

export interface ReviewRange {
  startDay: string;
  endDay: string;
}

export interface ReviewAssessment extends ReviewRange {
  practiceId: string;
  mode: ImpressionMode;
  question: string;
  answerKey: ImpressionKey;
  answerLabel: string;
  referenceStartDay: string | null;
  referenceEndDay: string | null;
  revision: number;
}

export interface ReviewAssessmentDraft extends ReviewRange {
  practiceId: string;
  mode: ImpressionMode;
  answerKey: ImpressionKey;
  expectedRevision: number | null;
}

export interface ReviewWeek extends ReviewRange {
  answers: ReviewAnswer[];
  plans: ReviewPlan[];
  assessment: ReviewAssessment | null;
  referenceAvailable: boolean;
}

export interface ReviewPractice {
  id: string;
  label: string;
  recordedDays: number;
  active: boolean;
  saved: boolean;
}

export interface ReviewHistoryPage {
  ranges: ReviewRange[];
  nextBefore: string | null;
}
