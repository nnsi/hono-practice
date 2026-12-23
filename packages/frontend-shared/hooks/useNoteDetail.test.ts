import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  NOTE_AUTOSAVE_DEBOUNCE_MS,
  type UseNoteDetailOptions,
  useNoteDetail,
} from "./useNoteDetail";

const savedNote = {
  id: "note-1",
  title: "saved title",
  content: "saved content",
  activityId: "activity-1",
};

const createNote = vi.fn<UseNoteDetailOptions["repository"]["createNote"]>();
const updateNote = vi.fn<UseNoteDetailOptions["repository"]["updateNote"]>();
const sync = vi.fn();

function setup(initial: Pick<UseNoteDetailOptions, "isNew" | "note">) {
  // repository / sync は、アプリ側と同じく毎レンダー新しい参照で渡す
  return renderHook(
    (props: Pick<UseNoteDetailOptions, "isNew" | "note">) =>
      useNoteDetail({
        ...props,
        repository: { createNote, updateNote },
        sync: () => sync(),
        untitledLabel: "Untitled",
      }),
    { initialProps: initial },
  );
}

function deferCreate() {
  let resolve!: (note: { id: string }) => void;
  let reject!: (error: Error) => void;
  createNote.mockReturnValueOnce(
    new Promise((res, rej) => {
      resolve = res;
      reject = rej;
    }),
  );
  return { resolve: () => resolve({ id: "created-1" }), reject };
}

const advance = (ms: number) =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });

describe("useNoteDetail", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.resetAllMocks();
    createNote.mockResolvedValue({ id: "created-1" });
    updateNote.mockResolvedValue(undefined);
  });

  afterEach(async () => {
    cleanup();
    await vi.runAllTimersAsync();
    vi.useRealTimers();
  });

  describe("flush の直列化", () => {
    it("createNote の完了前に自動保存・戻る・アンマウントの flush が重なっても1回だけ作成する", async () => {
      const create = deferCreate();
      const { result, unmount } = setup({ isNew: true, note: undefined });

      act(() => result.current.setTitle("title"));
      await advance(NOTE_AUTOSAVE_DEBOUNCE_MS);
      expect(createNote).toHaveBeenCalledTimes(1);

      const back = result.current.flush();
      unmount();
      await advance(0);
      expect(createNote).toHaveBeenCalledTimes(1);

      create.resolve();
      await back;
      await advance(0);

      expect(createNote).toHaveBeenCalledTimes(1);
      expect(updateNote).not.toHaveBeenCalled();
    });

    it("createNote の実行中に入力した内容を、作成後に updateNote で保存する", async () => {
      const create = deferCreate();
      const { result, unmount } = setup({ isNew: true, note: undefined });

      act(() => {
        result.current.setTitle("title");
        result.current.setContent("first");
      });
      await advance(NOTE_AUTOSAVE_DEBOUNCE_MS);
      act(() => result.current.setContent("final"));
      unmount();
      await advance(0);
      expect(updateNote).not.toHaveBeenCalled();

      create.resolve();
      await advance(0);

      expect(createNote).toHaveBeenCalledTimes(1);
      expect(createNote).toHaveBeenCalledWith({
        title: "title",
        content: "first",
        activityId: null,
      });
      expect(updateNote).toHaveBeenCalledTimes(1);
      expect(updateNote).toHaveBeenCalledWith("created-1", {
        title: "title",
        content: "final",
        activityId: null,
      });
    });

    it("createNote が失敗しても、次の flush で作成し直せる", async () => {
      const create = deferCreate();
      const { result } = setup({ isNew: true, note: undefined });

      act(() => result.current.setTitle("title"));
      const first = result.current.flush();
      const second = result.current.flush();
      const firstRejected = expect(first).rejects.toThrow("db error");
      await act(async () => {
        await Promise.resolve();
        create.reject(new Error("db error"));
        await firstRejected;
        await second;
      });

      expect(createNote).toHaveBeenCalledTimes(2);
      expect(result.current.createdId).toBe("created-1");
    });
  });

  describe("新規ノート", () => {
    it("入力が止まってから自動保存し、作成した ID と保存状態を返して同期を呼ぶ", async () => {
      const { result } = setup({ isNew: true, note: undefined });
      expect(result.current.isLoading).toBe(false);

      act(() => result.current.setContent("a"));
      await advance(NOTE_AUTOSAVE_DEBOUNCE_MS - 1);
      act(() => result.current.setContent("ab"));
      await advance(NOTE_AUTOSAVE_DEBOUNCE_MS - 1);
      expect(createNote).not.toHaveBeenCalled();

      await advance(1);
      expect(createNote).toHaveBeenCalledTimes(1);
      expect(createNote.mock.calls[0]?.[0].content).toBe("ab");
      expect(result.current.createdId).toBe("created-1");
      expect(result.current.saveState).toBe("saved");
      expect(sync).toHaveBeenCalledTimes(1);
    });

    it("何も入力していなければ作成しない", async () => {
      const { unmount } = setup({ isNew: true, note: undefined });
      await advance(NOTE_AUTOSAVE_DEBOUNCE_MS);
      unmount();
      await advance(0);
      expect(createNote).not.toHaveBeenCalled();
    });

    it("タイトルも本文も無ければ untitledLabel で作成する", async () => {
      const { result } = setup({ isNew: true, note: undefined });
      act(() => result.current.setActivityId("activity-1"));
      await advance(NOTE_AUTOSAVE_DEBOUNCE_MS);
      expect(createNote).toHaveBeenCalledWith({
        title: "Untitled",
        content: "",
        activityId: "activity-1",
      });
    });
  });

  describe("既存ノート", () => {
    it("読み込んだ値を初期値にし、変更が無ければ保存しない", async () => {
      const { result, rerender, unmount } = setup({
        isNew: false,
        note: undefined,
      });
      expect(result.current.isLoading).toBe(true);

      rerender({ isNew: false, note: savedNote });
      expect(result.current).toMatchObject({
        isLoading: false,
        notFound: false,
        title: savedNote.title,
        content: savedNote.content,
        activityId: savedNote.activityId,
      });

      await advance(NOTE_AUTOSAVE_DEBOUNCE_MS);
      unmount();
      await advance(0);
      expect(updateNote).not.toHaveBeenCalled();
      expect(createNote).not.toHaveBeenCalled();
    });

    it("購読の値が更新されても、編集中の内容を上書きしない", () => {
      const { result, rerender } = setup({ isNew: false, note: savedNote });
      act(() => result.current.setContent("editing"));
      rerender({
        isNew: false,
        note: { ...savedNote, content: "from server" },
      });
      expect(result.current.content).toBe("editing");
    });

    it("再レンダーだけでは保存せず、アンマウント時に未保存分を保存する", async () => {
      const { result, rerender, unmount } = setup({
        isNew: false,
        note: savedNote,
      });
      act(() => result.current.setContent("edited"));
      rerender({ isNew: false, note: savedNote });
      await advance(0);
      expect(updateNote).not.toHaveBeenCalled();

      unmount();
      await advance(0);
      expect(updateNote).toHaveBeenCalledTimes(1);
      expect(updateNote).toHaveBeenCalledWith("note-1", {
        title: savedNote.title,
        content: "edited",
        activityId: savedNote.activityId,
      });
    });

    it("存在しないノートは notFound になる", () => {
      const { result } = setup({ isNew: false, note: null });
      expect(result.current.notFound).toBe(true);
      expect(result.current.isLoading).toBe(false);
    });
  });
});
