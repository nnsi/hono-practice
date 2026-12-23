// @vitest-environment jsdom
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  params: { noteId: "new" },
  navigate: vi.fn(),
  syncAll: vi.fn(),
  repository: {
    createNote: vi.fn(),
    updateNote: vi.fn(),
    getNoteById: vi.fn(),
  },
}));

vi.mock("expo-router", () => ({
  useLocalSearchParams: () => mocks.params,
  useRouter: () => ({ navigate: mocks.navigate }),
}));
vi.mock("@packages/i18n", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
vi.mock("../../hooks/useActivities", () => ({
  useActivities: () => ({ activities: [] }),
}));
vi.mock("../../sync/syncEngine", () => ({
  syncEngine: { syncAll: mocks.syncAll },
}));
vi.mock("../../repositories/noteRepository", () => ({
  noteRepository: mocks.repository,
}));
vi.mock("../../utils/errorReporter", () => ({ reportError: vi.fn() }));

import { useNoteDetailPage } from "./useNoteDetailPage";

describe("useNoteDetailPage (mobile)", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.params.noteId = "new";
    mocks.repository.updateNote.mockResolvedValue(undefined);
  });

  afterEach(cleanup);

  it("createNote の完了前に戻る操作とアンマウントが重なっても1回だけ作成し、最後の入力を保存する", async () => {
    let resolveCreate!: (note: { id: string }) => void;
    mocks.repository.createNote.mockReturnValue(
      new Promise((resolve) => {
        resolveCreate = resolve;
      }),
    );
    const { result, unmount } = renderHook(() => useNoteDetailPage());

    act(() => result.current.setContent("first"));
    const back1 = result.current.handleBack();
    await waitFor(() =>
      expect(mocks.repository.createNote).toHaveBeenCalledTimes(1),
    );
    act(() => result.current.setContent("final"));
    const back2 = result.current.handleBack();
    unmount();

    resolveCreate({ id: "note-1" });
    await Promise.all([back1, back2]);

    expect(mocks.repository.createNote).toHaveBeenCalledTimes(1);
    expect(mocks.repository.updateNote).toHaveBeenCalledWith(
      "note-1",
      expect.objectContaining({ content: "final" }),
    );
    expect(mocks.syncAll).toHaveBeenCalled();
    expect(mocks.navigate).toHaveBeenCalledWith("/(tabs)/notes");
  });

  it("新規は edit で始まる", () => {
    const { result } = renderHook(() => useNoteDetailPage());
    expect(result.current.mode).toBe("edit");
  });

  it("既存ノートは view で始まり、startEditing で edit に切り替わる", async () => {
    mocks.params.noteId = "note-1";
    mocks.repository.getNoteById.mockResolvedValue({
      id: "note-1",
      title: "title",
      content: "content",
      activityId: null,
    });
    const { result } = renderHook(() => useNoteDetailPage());
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    expect(result.current.content).toBe("content");
    expect(result.current.mode).toBe("view");
    act(() => result.current.startEditing());
    expect(result.current.mode).toBe("edit");
  });
});
