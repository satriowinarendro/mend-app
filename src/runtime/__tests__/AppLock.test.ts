import React from "react";
import { fireEvent, render, waitFor } from "@testing-library/react-native";
import { authenticateAsync } from "expo-local-authentication";
import { Text } from "react-native";
import { AppLockGate } from "../AppLock";
import { setForeground, setLockPreference, setUnlocked } from "../sessionState";

jest.mock("expo-local-authentication", () => ({
  authenticateAsync: jest.fn(),
}));
jest.mock("../../storage/backupFile", () => ({
  storageNative: () => ({ hasAppLockMarker: async () => true }),
}));
jest.mock("../../storage/database", () => ({
  resumeInterruptedDeletion: async () => undefined,
}));
jest.mock("expo-image", () => ({
  Image: () => null,
}));
jest.mock(
  "react-native-safe-area-context",
  () =>
    jest.requireActual<{ default: unknown }>(
      "react-native-safe-area-context/jest/mock",
    ).default,
);

test("P05: the gate hides protected content until device authentication succeeds", async () => {
  setForeground(true, true);
  setLockPreference(true);
  setUnlocked(false);
  jest
    .mocked(authenticateAsync)
    .mockResolvedValueOnce({ success: false, error: "user_cancel" })
    .mockResolvedValueOnce({ success: true });

  const view = await render(
    React.createElement(
      AppLockGate,
      {} as React.ComponentProps<typeof AppLockGate>,
      React.createElement(Text, null, "Synthetic protected content"),
    ),
  );
  const unlock = await view.findByRole("button", { name: "Unlock Mend" });
  expect(view.queryByText("Synthetic protected content")).toBeNull();
  await fireEvent.press(unlock);
  await view.findByText("Unlock was cancelled. Try again.");
  expect(view.queryByText("Synthetic protected content")).toBeNull();
  await fireEvent.press(view.getByRole("button", { name: "Unlock Mend" }));
  await waitFor(() =>
    expect(view.getByText("Synthetic protected content")).toBeTruthy(),
  );
  expect(view.queryByText("Mend is locked")).toBeNull();
  await view.unmount();
});
