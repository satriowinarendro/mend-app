import React from "react";
import { fireEvent, render, waitFor } from "@testing-library/react-native";
import { getPractice } from "../../features/practices/catalog";
import {
  answerSnapshot,
  WRITING_TEMPLATES,
  type AnswerBlock,
} from "../../features/journal/guidance";
import {
  JournalGuidancePanel,
  type JournalGuidancePanelProps,
} from "../journal/JournalGuidancePanel";

const day = "2026-12-22";
const safety = { contactPaused: false, fullPaused: false, rest: false };

async function setup(overrides: Partial<JournalGuidancePanelProps> = {}) {
  const props: JournalGuidancePanelProps = {
    mode: "write",
    day,
    today: day,
    activeIds: ["decisions.01", "listen.01"],
    safety,
    answers: [],
    onClose: jest.fn(),
    onAnswer: jest.fn(),
    onRemoveAnswer: jest.fn(),
    onPrompt: jest.fn(),
    onTemplate: jest.fn(),
    ...overrides,
  };
  return {
    ...(await render(React.createElement(JournalGuidancePanel, props))),
    props,
  };
}

test("preview and browse are read-only until a question is explicitly added", async () => {
  const app = await setup();
  await fireEvent.press(app.getByRole("button", { name: "Another" }));
  await fireEvent.press(app.getByRole("button", { name: "Browse questions" }));
  await fireEvent.changeText(
    app.getByLabelText("Search writing questions"),
    "not a question",
  );
  expect(app.getByText("No matching questions.")).toBeTruthy();
  await fireEvent.press(app.getByRole("button", { name: "Clear search" }));
  await fireEvent.press(
    app.getByRole("button", { name: "Decisions & teamwork" }),
  );
  const prompt =
    "If I asked for my partner’s view, what was I still willing to change?";
  await fireEvent.press(app.getByRole("button", { name: prompt }));
  expect(app.props.onPrompt).not.toHaveBeenCalled();
  await fireEvent.press(app.getByRole("button", { name: "Back" }));
  await fireEvent.press(app.getByRole("button", { name: prompt }));
  await fireEvent.press(app.getByRole("button", { name: "Add to journal" }));
  expect(app.props.onPrompt).toHaveBeenCalledWith(
    expect.objectContaining({ text: prompt }),
  );
  await waitFor(() => expect(app.props.onTemplate).not.toHaveBeenCalled());
});

test.each(WRITING_TEMPLATES.map((item) => item.name))(
  "template %s can be previewed and cancelled without writing",
  async (name) => {
    const app = await setup();
    await fireEvent.press(app.getByRole("button", { name: "Guided writing" }));
    await fireEvent.press(app.getByRole("button", { name }));
    expect(app.getAllByRole("checkbox").length).toBeGreaterThanOrEqual(2);
    await fireEvent.press(app.getByRole("button", { name: "Back" }));
    await fireEvent.press(app.getByRole("button", { name: "Close" }));
    expect(app.props.onTemplate).not.toHaveBeenCalled();
    expect(app.props.onClose).toHaveBeenCalledTimes(1);
  },
);

test("a template can insert a selected subset", async () => {
  const app = await setup();
  await fireEvent.press(app.getByRole("button", { name: "Guided writing" }));
  await fireEvent.press(app.getByRole("button", { name: "A mistake I made" }));
  await fireEvent.press(
    app.getByRole("checkbox", { name: "What impact could I see?" }),
  );
  await fireEvent.press(
    app.getByRole("button", { name: "Add selected questions" }),
  );
  expect(app.props.onTemplate).toHaveBeenCalledWith(
    expect.arrayContaining([
      expect.objectContaining({ text: "What did I do or leave undone?" }),
    ]),
  );
  expect(jest.mocked(app.props.onTemplate).mock.calls[0][0]).toHaveLength(3);
});

test("quick answers are explicit and correction and removal are separate", async () => {
  const practice = getPractice("decisions.01")!;
  const answer = answerSnapshot(practice, "mixed", day, day)!;
  const saved: AnswerBlock = {
    id: "answer",
    kind: "answer",
    answer,
    answeredAt: 1,
    position: 0,
    revision: 1,
    createdAt: 1,
    updatedAt: 1,
  };
  const app = await setup({ mode: "quick", answers: [saved] });
  await fireEvent.press(
    app.getByRole("button", { name: /Check in before I say yes.*Edit/ }),
  );
  expect(app.props.onAnswer).not.toHaveBeenCalled();
  await fireEvent.press(app.getByRole("radio", { name: "Before I agreed" }));
  await fireEvent.press(
    app.getByRole("button", { name: "Save updated answer" }),
  );
  expect(app.props.onAnswer).toHaveBeenCalledWith(
    expect.objectContaining({ answerLabel: "Before I agreed" }),
  );
  await fireEvent.press(app.getByRole("button", { name: "Remove answer" }));
  await fireEvent.press(app.getByRole("button", { name: "Cancel removal" }));
  expect(app.props.onRemoveAnswer).not.toHaveBeenCalled();
  await fireEvent.press(app.getByRole("button", { name: "Remove answer" }));
  await fireEvent.press(app.getByRole("button", { name: "Confirm removal" }));
  expect(app.props.onRemoveAnswer).toHaveBeenCalledWith("decisions.01");
});

test("pause hides new contact suggestions and preserves explicit correction of a saved answer", async () => {
  const practice = getPractice("decisions.01")!;
  const answer = answerSnapshot(practice, "mixed", day, day)!;
  const saved: AnswerBlock = {
    id: "answer",
    kind: "answer",
    answer,
    answeredAt: 1,
    position: 0,
    revision: 1,
    createdAt: 1,
    updatedAt: 1,
  };
  const paused = { ...safety, contactPaused: true };
  const write = await setup({ safety: paused });
  expect(write.getByText("What’s on my mind?")).toBeTruthy();
  await write.unmount();
  const quick = await setup({
    mode: "quick",
    safety: paused,
    initialPracticeId: practice.id,
    answers: [saved],
  });
  await fireEvent.press(quick.getByRole("radio", { name: "Before I agreed" }));
  await fireEvent.press(
    quick.getByRole("button", { name: "Save updated answer" }),
  );
  expect(quick.props.onAnswer).toHaveBeenCalledTimes(1);
  await quick.unmount();
  const fresh = await setup({
    mode: "quick",
    safety: paused,
    initialPracticeId: practice.id,
  });
  expect(fresh.queryByRole("radio")).toBeNull();
});

test("save failures expose a retry without losing the preview", async () => {
  const app = await setup({
    error: "Could not save. Your draft is still here.",
    onRetry: jest.fn(),
  });
  expect(app.getByRole("alert")).toBeTruthy();
  await fireEvent.press(app.getByRole("button", { name: "Retry" }));
  expect(app.props.onRetry).toHaveBeenCalledTimes(1);
  expect(app.getByRole("button", { name: "Add to journal" })).toBeTruthy();
});
