import { act, renderHook, waitFor } from "@testing-library/react-native";
import type { NoteListQuery, NotePage } from "../../../features/notes/types";
import { listNotes } from "../../../storage/noteRepository";
import { useNotePages } from "../useNotePages";

jest.mock("expo-router", () => ({
  useFocusEffect: (effect: () => void | (() => void)) =>
    jest
      .requireActual<typeof import("react")>("react")
      .useEffect(effect, [effect]),
}));
jest.mock("../../../storage/noteRepository", () => ({ listNotes: jest.fn() }));

const read = jest.mocked(listNotes);
function page(id: string, next = false): NotePage {
  return {
    pins: [],
    items: [],
    total: 2,
    pinCount: 0,
    monthCounts: {},
    nextCursor: next ? { day: "2026-12-01", id } : null,
  };
}
function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

beforeEach(() => read.mockReset());

it("ignores stale results and uses a compact first page for search", async () => {
  const old = deferred<NotePage>();
  read.mockReturnValueOnce(old.promise).mockResolvedValueOnce(page("new"));
  const hook = await renderHook(
    ({ query }: { query: NoteListQuery }) => useNotePages(query, true),
    {
      initialProps: { query: { search: "old" } },
    },
  );
  await hook.rerender({ query: { search: "new" } });
  await waitFor(() => expect(hook.result.current.pages).toHaveLength(1));
  expect(read).toHaveBeenCalledWith(
    expect.objectContaining({ search: "new", limit: 3 }),
  );
  await act(async () => {
    old.resolve(page("old"));
    await old.promise;
  });
  expect(hook.result.current.pages?.[0].nextCursor).toBeNull();
  await hook.unmount();
});

it("pages with a cursor and retries a failed next page", async () => {
  const query = { search: "dinner" };
  read
    .mockResolvedValueOnce(page("first", true))
    .mockRejectedValueOnce(new Error("synthetic"))
    .mockResolvedValueOnce(page("last"));
  const hook = await renderHook(() => useNotePages(query, true));
  await waitFor(() => expect(hook.result.current.pages).toHaveLength(1));
  await act(async () => hook.result.current.loadMore());
  await waitFor(() => expect(hook.result.current.failure).toBe("more"));
  await act(async () => hook.result.current.loadMore());
  await waitFor(() => expect(hook.result.current.pages).toHaveLength(2));
  expect(read).toHaveBeenLastCalledWith(
    expect.objectContaining({
      cursor: { day: "2026-12-01", id: "first" },
      limit: 30,
    }),
  );
  await hook.unmount();
});
