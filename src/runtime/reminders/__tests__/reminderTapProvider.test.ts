import React from "react";
import { render, waitFor } from "@testing-library/react-native";
import { ReminderTapProvider } from "../ReminderTapProvider";
import { reminderOpenBridge } from "../reminderOpenBridge";
import { resolveReminderGroup } from "../resolveReminderGroup";

const mockRouter = { push: jest.fn(), replace: jest.fn() };
jest.mock("expo-router", () => ({
  useRouter: () => mockRouter,
  useRootNavigationState: () => ({ key: "root" }),
}));
jest.mock("../reminderOpenBridge", () => ({
  reminderOpenBridge: {
    consume: jest.fn(),
    resolve: jest.fn(),
    subscribe: jest.fn(),
  },
}));
jest.mock("../resolveReminderGroup", () => ({
  resolveReminderGroup: jest.fn(),
}));

const group = {
  generation: "generation-1",
  members: [{ slot: "a".repeat(64), trigger: 10 }],
};
const target = {
  kind: "transition" as const,
  id: "one",
  label: "After work",
  revision: 1,
  trigger: 10,
};

beforeEach(() => {
  jest.clearAllMocks();
  jest
    .mocked(reminderOpenBridge.subscribe)
    .mockReturnValue({ remove: jest.fn() });
  jest
    .mocked(resolveReminderGroup)
    .mockImplementation(async (read) => ((await read()) ? [target] : []));
});

it("F11: waits for protected setup, consumes once and ignores duplicate opens", async () => {
  jest
    .mocked(reminderOpenBridge.consume)
    .mockResolvedValueOnce(group)
    .mockResolvedValueOnce(group);
  const view = await render(
    React.createElement(ReminderTapProvider, { enabled: false }, null),
  );
  expect(reminderOpenBridge.consume).not.toHaveBeenCalled();
  expect(reminderOpenBridge.subscribe).not.toHaveBeenCalled();
  await view.rerender(
    React.createElement(ReminderTapProvider, { enabled: true }, null),
  );
  await waitFor(() =>
    expect(mockRouter.push).toHaveBeenCalledWith("/reminders"),
  );
  const listener = jest.mocked(reminderOpenBridge.subscribe).mock.calls[0][0];
  listener();
  await waitFor(() =>
    expect(reminderOpenBridge.consume).toHaveBeenCalledTimes(2),
  );
  expect(mockRouter.push).toHaveBeenCalledTimes(1);
  expect(mockRouter.replace).not.toHaveBeenCalled();
});

it("F11: stale cold opens go to Today and stale warm opens preserve the current route", async () => {
  jest
    .mocked(reminderOpenBridge.consume)
    .mockResolvedValueOnce(group)
    .mockResolvedValueOnce({
      ...group,
      generation: "generation-2",
    });
  jest.mocked(resolveReminderGroup).mockImplementation(async (read) => {
    await read();
    return [];
  });
  await render(
    React.createElement(ReminderTapProvider, { enabled: true }, null),
  );
  await waitFor(() =>
    expect(mockRouter.replace).toHaveBeenCalledWith("/today"),
  );
  jest.mocked(reminderOpenBridge.subscribe).mock.calls[0][0]();
  await waitFor(() =>
    expect(reminderOpenBridge.consume).toHaveBeenCalledTimes(2),
  );
  expect(mockRouter.replace).toHaveBeenCalledTimes(1);
  expect(mockRouter.push).not.toHaveBeenCalled();
});
