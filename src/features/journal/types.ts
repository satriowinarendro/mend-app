export interface JournalPrompt {
  id: string;
  text: string;
  templateId?: string;
}

export interface JournalAnswerSnapshot {
  practiceId: string;
  practiceLabel?: string;
  questionVersion: number;
  question: string;
  answerKey: string;
  answerLabel: string;
}

interface JournalBlockBase {
  id: string;
  position: number;
  revision: number;
  createdAt: number;
  updatedAt: number;
}

export type JournalBlock =
  | (JournalBlockBase & { kind: "text"; text: string })
  | (JournalBlockBase & {
      kind: "prompt";
      text: string;
      promptId: string;
      templateId: string | null;
    })
  | (JournalBlockBase & { kind: "marker"; text: string })
  | (JournalBlockBase & {
      kind: "answer";
      answer: JournalAnswerSnapshot;
      answeredAt: number;
    });

export interface JournalDay {
  id: string;
  day: string;
  zone: string;
  revision: number;
  archived: boolean;
  lastWritingAt: number | null;
  blocks: JournalBlock[];
}

interface JournalCommandBase {
  id: string;
  day: string;
  zone: string;
}

export type JournalCommand = JournalCommandBase &
  (
    | {
        type: "appendText";
        blockId: string;
        text: string;
        afterBlockId?: string;
        marker?: { id: string; text: string };
      }
    | {
        type: "updateText";
        blockId: string;
        text: string;
        expectedRevision: number;
      }
    | { type: "appendPrompt"; blockId: string; prompt: JournalPrompt }
    | {
        type: "appendTemplate";
        blocks: { blockId: string; prompt: JournalPrompt }[];
      }
    | {
        type: "updatePrompt";
        blockId: string;
        text: string;
        expectedRevision: number;
      }
    | {
        type: "updateMarker";
        blockId: string;
        text: string;
        expectedRevision: number;
      }
    | { type: "removeBlock"; blockId: string; expectedRevision: number }
    | {
        type: "setAnswer";
        blockId: string;
        answer: JournalAnswerSnapshot;
        expectedRevision: number | null;
      }
    | {
        type: "removeAnswer";
        practiceId: string;
        blockId: string;
        expectedRevision: number;
      }
    | { type: "archive" | "restore"; expectedRevision: number }
  );

export interface JournalNeighbors {
  previous: string | null;
  next: string | null;
}
