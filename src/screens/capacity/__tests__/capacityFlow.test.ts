import React, { useState } from "react";
import { Text, Pressable } from "react-native";
import { fireEvent, render, waitFor } from "@testing-library/react-native";
import type {
  CapacityCommand,
  CapacityEvent,
} from "../../../features/journal/types";
import type { CapacityServices } from "../capacityServices";
import {
  CapacityEditorBlocked,
  CapacitySavedRefreshFailed,
  useCapacityFlow,
} from "../useCapacityFlow";

jest.mock("react-native-safe-area-context", () => ({
  SafeAreaView: jest.requireActual("react-native").View,
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));

const day = "2026-12-21";
const event: CapacityEvent = {
  id: "event-1",
  day,
  zone: "UTC",
  offsetMinutes: 0,
  recordedAt: Date.parse("2026-12-21T08:20:00Z"),
  level: "low",
  revision: 1,
};

function services(): CapacityServices {
  return {
    captureLog: jest.fn((id, level) => ({
      id,
      day,
      zone: "UTC",
      offsetMinutes: 0,
      recordedAt: event.recordedAt,
      type: "log",
      level,
    })),
    applyCapacity: jest.fn(async (command: CapacityCommand) => ({
      day: command.day,
      capacityEvents: [event],
    })),
    applyThought: jest.fn(async () => null),
    readEvents: jest.fn(async () => [event]),
    readEntry: jest.fn(async () => null),
  };
}

function Flow({
  service,
  onEditorBlocked = () => undefined,
  applyCapacity,
  refresh,
}: {
  service: CapacityServices;
  onEditorBlocked?: () => void;
  applyCapacity?: CapacityServices["applyCapacity"];
  refresh?: () => Promise<void>;
}) {
  const [events, setEvents] = useState([event]);
  const sequence = React.useRef(0);
  const flow = useCapacityFlow({
    day,
    today: day,
    events,
    makeId: () => "new-id-" + ++sequence.current,
    services: service,
    applyCapacity,
    onEditorBlocked,
    refresh,
    onResult: (result) => setEvents(result?.capacityEvents ?? []),
  });
  return React.createElement(
    React.Fragment,
    null,
    React.createElement(
      Pressable,
      { accessibilityRole: "button", onPress: () => flow.log("low") },
      React.createElement(Text, null, "Log"),
    ),
    React.createElement(
      Pressable,
      {
        accessibilityRole: "button",
        onPress: () => {
          flow.log("low");
          flow.log("low");
        },
      },
      React.createElement(Text, null, "Log twice"),
    ),
    React.createElement(
      Pressable,
      {
        accessibilityRole: "button",
        onPress: () => flow.open({ kind: "thought", event }),
      },
      React.createElement(Text, null, "Thought"),
    ),
    flow.notification,
    flow.visibleError,
    flow.overlay,
  );
}

it("Q247: cancelling a failed thought cannot save it on a later capacity action", async () => {
  const service = services();
  jest.mocked(service.applyThought).mockRejectedValueOnce(new Error("offline"));
  const screen = await render(React.createElement(Flow, { service }));
  await fireEvent.press(screen.getByRole("button", { name: "Thought" }));
  await fireEvent.changeText(
    screen.getByLabelText("Write in your journal"),
    "Private",
  );
  await fireEvent.press(
    screen.getByRole("button", { name: "Save to journal" }),
  );
  await waitFor(() =>
    expect(
      screen.getAllByRole("button", { name: "Retry" }).length,
    ).toBeGreaterThan(0),
  );
  expect(jest.mocked(service.applyThought).mock.calls[0][0]).toMatchObject({
    type: "appendText",
    day,
    text: "8:20 am · Private",
  });
  await fireEvent.press(screen.getByRole("button", { name: "Cancel save" }));
  await fireEvent.press(screen.getByRole("button", { name: "Log" }));
  await waitFor(() => expect(service.applyCapacity).toHaveBeenCalledTimes(1));
  expect(service.applyThought).toHaveBeenCalledTimes(1);
  await fireEvent.press(screen.getByRole("button", { name: "Thought" }));
  expect(screen.getByLabelText("Write in your journal").props.value).toBe("");
  await screen.unmount();
});

it("keeps an unsaved capacity thought when the sheet is dismissed", async () => {
  const service = services();
  const screen = await render(React.createElement(Flow, { service }));
  await fireEvent.press(screen.getByRole("button", { name: "Thought" }));
  await fireEvent.changeText(
    screen.getByLabelText("Write in your journal"),
    "Draft",
  );
  await fireEvent.press(screen.getByRole("button", { name: "Close" }));
  expect(service.applyThought).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByRole("button", { name: "Thought" }));
  expect(screen.getByLabelText("Write in your journal").props.value).toBe(
    "Draft",
  );
  await screen.unmount();
});

it("Q246: cancelling a failed tap preserves independently queued taps", async () => {
  const service = services();
  jest
    .mocked(service.applyCapacity)
    .mockRejectedValueOnce(new Error("offline"));
  const screen = await render(React.createElement(Flow, { service }));
  await fireEvent.press(screen.getByRole("button", { name: "Log twice" }));
  await waitFor(() =>
    expect(screen.getByRole("button", { name: "Cancel save" })).toBeTruthy(),
  );
  await fireEvent.press(screen.getByRole("button", { name: "Cancel save" }));
  await waitFor(() => expect(service.applyCapacity).toHaveBeenCalledTimes(2));
  const calls = jest.mocked(service.applyCapacity).mock.calls;
  expect(calls[0][0].id).not.toBe(calls[1][0].id);
  await screen.unmount();
});

it("Q245: retries the same captured command after a failed save", async () => {
  const service = services();
  jest
    .mocked(service.applyCapacity)
    .mockRejectedValueOnce(new Error("offline"));
  const screen = await render(React.createElement(Flow, { service }));
  await fireEvent.press(screen.getByRole("button", { name: "Log" }));
  await waitFor(() =>
    expect(screen.getByRole("button", { name: "Retry" })).toBeTruthy(),
  );
  await fireEvent.press(screen.getByRole("button", { name: "Retry" }));
  await waitFor(() => expect(service.applyCapacity).toHaveBeenCalledTimes(2));
  expect(service.captureLog).toHaveBeenCalledTimes(1);
  expect(jest.mocked(service.applyCapacity).mock.calls[0][0]).toBe(
    jest.mocked(service.applyCapacity).mock.calls[1][0],
  );
  await screen.unmount();
});

it("Q245: routes a failed prose flush to journal recovery without queuing a capacity retry", async () => {
  const service = services();
  const onEditorBlocked = jest.fn();
  const applyCapacity = jest.fn(async () => {
    throw new CapacityEditorBlocked();
  });
  const screen = await render(
    React.createElement(Flow, { service, onEditorBlocked, applyCapacity }),
  );
  await fireEvent.press(screen.getByRole("button", { name: "Log" }));
  await waitFor(() => expect(onEditorBlocked).toHaveBeenCalledTimes(1));
  expect(screen.queryByRole("button", { name: "Retry" })).toBeNull();
  await screen.unmount();
});

it("Q245: a committed change with a failed refresh retries only the read", async () => {
  const service = services();
  const applyCapacity = jest.fn(async () => {
    throw new CapacitySavedRefreshFailed({ day, capacityEvents: [event] });
  });
  const refresh = jest.fn(async () => undefined);
  const screen = await render(
    React.createElement(Flow, { service, applyCapacity, refresh }),
  );
  await fireEvent.press(screen.getByRole("button", { name: "Log" }));
  await waitFor(() =>
    expect(screen.getByRole("button", { name: "Retry" })).toBeTruthy(),
  );
  await fireEvent.press(screen.getByRole("button", { name: "Retry" }));
  await waitFor(() => expect(refresh).toHaveBeenCalledTimes(1));
  expect(applyCapacity).toHaveBeenCalledTimes(1);
  await screen.unmount();
});

it("Q245: rejects a tap captured on a different local day", async () => {
  const service = services();
  jest.mocked(service.captureLog).mockImplementationOnce((id, level) => ({
    id,
    type: "log",
    day: "2026-12-22",
    zone: "UTC",
    offsetMinutes: 0,
    recordedAt: event.recordedAt,
    level,
  }));
  const screen = await render(React.createElement(Flow, { service }));
  await fireEvent.press(screen.getByRole("button", { name: "Log" }));
  expect(service.applyCapacity).not.toHaveBeenCalled();
  expect(screen.getByText(/Today has changed/)).toBeTruthy();
  await screen.unmount();
});
