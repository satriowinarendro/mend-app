import type { M1State } from "../../features/practices/types";
import { createM1Store } from "../m1Store";

const initial: M1State = {
  calendarDay: "2026-12-23",
  setupComplete: false,
  discovery: [],
  activeIds: [],
  savedIds: [],
  contexts: {},
  pauses: {},
  dayChoice: null,
};

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

test("no private snapshot is exposed before protected storage opens", async () => {
  const read = deferred<M1State>();
  const store = createM1Store({
    read: () => read.promise,
    apply: async () => initial,
  });
  const opening = store.initialize();
  expect(store.getSnapshot()).toEqual({
    status: "loading",
    state: null,
    error: null,
  });
  expect(await store.dispatch({ type: "completeSetup" })).toBe(false);
  read.resolve(initial);
  await opening;
  expect(store.getSnapshot()).toEqual({
    status: "ready",
    state: initial,
    error: null,
  });
});

test("failed open stays closed and can be retried without replacing data", async () => {
  const read = jest
    .fn()
    .mockRejectedValueOnce(new Error("private detail"))
    .mockResolvedValueOnce(initial);
  const store = createM1Store({ read, apply: async () => initial });
  await store.initialize();
  expect(store.getSnapshot()).toMatchObject({
    status: "unavailable",
    state: null,
  });
  expect(JSON.stringify(store.getSnapshot())).not.toContain("private detail");
  await store.initialize();
  expect(store.getSnapshot()).toMatchObject({
    status: "ready",
    state: initial,
  });
});

test("M0.3: overlapping retries share one protected read and never write", async () => {
  const reopening = deferred<M1State>();
  const read = jest
    .fn()
    .mockRejectedValueOnce(new Error("private detail"))
    .mockReturnValueOnce(reopening.promise);
  const apply = jest.fn(async () => initial);
  const store = createM1Store({ read, apply });
  await store.initialize();
  const first = store.retry();
  await store.retry();
  expect(read).toHaveBeenCalledTimes(2);
  expect(store.getSnapshot()).toEqual({
    status: "loading",
    state: null,
    error: null,
  });
  expect(await store.dispatch({ type: "completeSetup" })).toBe(false);
  reopening.resolve(initial);
  await first;
  expect(store.getSnapshot()).toMatchObject({
    status: "ready",
    state: initial,
  });
  expect(apply).not.toHaveBeenCalled();
});

test("M0.3: a slow failed retry does not wait for extra feedback time", async () => {
  jest.useFakeTimers();
  try {
    let rejectRead!: (error: Error) => void;
    const slowRead = new Promise<M1State>((_, reject) => {
      rejectRead = reject;
    });
    const read = jest
      .fn()
      .mockRejectedValueOnce(new Error("private detail"))
      .mockReturnValueOnce(slowRead);
    const store = createM1Store({ read, apply: async () => initial });
    await store.initialize();
    const retry = store.retry();
    jest.advanceTimersByTime(750);
    rejectRead(new Error("private detail"));
    await Promise.resolve();
    expect(store.getSnapshot()).toMatchObject({
      status: "unavailable",
      state: null,
    });
    await retry;
    expect(jest.getTimerCount()).toBe(0);
  } finally {
    jest.useRealTimers();
  }
});

test("writes publish only after persistence and reject overlapping changes", async () => {
  const save = deferred<M1State>();
  const apply = jest.fn(() => save.promise);
  const store = createM1Store({ read: async () => initial, apply });
  await store.initialize();
  const first = store.dispatch({ type: "completeSetup" });
  expect(await store.dispatch({ type: "completeSetup" })).toBe(false);
  expect(store.getSnapshot()).toMatchObject({ state: initial });
  const completed = { ...initial, setupComplete: true };
  save.resolve(completed);
  expect(await first).toBe(true);
  expect(store.getSnapshot()).toMatchObject({ state: completed });
  expect(apply).toHaveBeenCalledTimes(1);
});

test("failed writes preserve the last committed snapshot", async () => {
  const store = createM1Store({
    read: async () => initial,
    apply: async () => {
      throw new Error("private detail");
    },
  });
  await store.initialize();
  expect(await store.dispatch({ type: "completeSetup" })).toBe(false);
  expect(store.getSnapshot()).toMatchObject({
    status: "ready",
    state: initial,
  });
  expect(JSON.stringify(store.getSnapshot())).not.toContain("private detail");
});

test("foreground refresh waits for a write and publishes the latest read", async () => {
  const save = deferred<M1State>();
  const updated = { ...initial, setupComplete: true };
  const read = jest
    .fn()
    .mockResolvedValueOnce(initial)
    .mockResolvedValueOnce(updated);
  const store = createM1Store({ read, apply: () => save.promise });
  await store.initialize();
  const writing = store.dispatch({ type: "completeSetup" });
  await store.refresh();
  expect(read).toHaveBeenCalledTimes(1);
  save.resolve(updated);
  await writing;
  await store.refresh();
  expect(store.getSnapshot()).toMatchObject({
    status: "ready",
    state: updated,
  });
});

test("refresh failure closes the private snapshot until retry", async () => {
  const read = jest
    .fn()
    .mockResolvedValueOnce(initial)
    .mockRejectedValueOnce(new Error("private detail"));
  const store = createM1Store({ read, apply: async () => initial });
  await store.initialize();
  await store.refresh();
  expect(store.getSnapshot()).toMatchObject({
    status: "unavailable",
    state: null,
  });
  expect(await store.dispatch({ type: "completeSetup" })).toBe(false);
  expect(JSON.stringify(store.getSnapshot())).not.toContain("private detail");
});

test("writes wait for an in-flight foreground refresh", async () => {
  const next = deferred<M1State>();
  const read = jest
    .fn()
    .mockResolvedValueOnce(initial)
    .mockReturnValueOnce(next.promise);
  const apply = jest.fn(async () => ({ ...initial, setupComplete: true }));
  const store = createM1Store({ read, apply });
  await store.initialize();
  const refreshing = store.refresh();
  const writing = store.dispatch({ type: "completeSetup" });
  expect(apply).not.toHaveBeenCalled();
  next.resolve(initial);
  await refreshing;
  expect(await writing).toBe(true);
  expect(apply).toHaveBeenCalledTimes(1);
});

test("a staged restore keeps the last snapshot during automatic refresh", async () => {
  let paused = false;
  const read = jest.fn(async () => {
    if (paused) throw new Error("Storage is frozen");
    return initial;
  });
  const store = createM1Store({
    read,
    apply: async () => initial,
    isPaused: () => paused,
  });
  await store.initialize();
  paused = true;
  await store.refresh();
  expect(read).toHaveBeenCalledTimes(1);
  expect(store.getSnapshot()).toMatchObject({
    status: "ready",
    state: initial,
  });
});

test("a refresh interrupted by staging does not unmount the current snapshot", async () => {
  let paused = false;
  const read = jest.fn(async () => initial);
  const store = createM1Store({
    read,
    apply: async () => initial,
    isPaused: () => paused,
  });
  await store.initialize();
  const refresh = store.refresh();
  paused = true;
  await refresh;
  expect(read).toHaveBeenCalledTimes(1);
  expect(store.getSnapshot()).toMatchObject({
    status: "ready",
    state: initial,
  });
});
