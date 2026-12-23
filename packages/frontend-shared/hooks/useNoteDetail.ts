import { useCallback, useEffect, useRef, useState } from "react";

import { deriveNoteTitleFromContent } from "../utils/noteMarkdownBlocks";

export const NOTE_AUTOSAVE_DEBOUNCE_MS = 800;

export type NoteSaveState = "idle" | "saving" | "saved";

type NoteFields = {
  title: string;
  content: string;
  activityId: string | null;
};

type PersistedSnapshot = NoteFields & { id: string | null };

export type UseNoteDetailOptions = {
  isNew: boolean;
  /** 購読中のノート。undefined は読み込み中（新規を含む）、null は存在しないことを表す */
  note: (NoteFields & { id: string }) | null | undefined;
  repository: {
    createNote: (input: NoteFields) => Promise<{ id: string }>;
    updateNote: (id: string, changes: NoteFields) => Promise<void>;
  };
  /** 保存後の同期の呼び出し */
  sync: () => void;
  untitledLabel: string;
};

export function useNoteDetail(options: UseNoteDetailOptions) {
  const { isNew, note } = options;
  const notFound = !isNew && note === null;

  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [activityId, setActivityId] = useState<string | null>(null);
  const [saveState, setSaveState] = useState<NoteSaveState>("idle");
  const [initialized, setInitialized] = useState(isNew);
  const [createdId, setCreatedId] = useState<string | null>(null);

  const persistedRef = useRef<PersistedSnapshot>({
    id: null,
    title: "",
    content: "",
    activityId: null,
  });
  const latestRef = useRef({ title, content, activityId });
  latestRef.current = { title, content, activityId };
  // flush の参照を固定するため ref 経由で読む。flush が変わると、アンマウント用
  // effect の cleanup が再レンダーのたびに走って保存してしまう。
  const optionsRef = useRef(options);
  optionsRef.current = options;
  // flush の直列化用チェーン。debounce / アンマウント / 戻る操作などから
  // 多重発火しても、常に直前の flush 完了後に実行されるようにする（重複作成防止）。
  // 「in-flight中はスキップ」方式は最後の入力を取りこぼす可能性があるため使わない。
  const flushChainRef = useRef<Promise<void>>(Promise.resolve());

  useEffect(() => {
    if (!isNew && note && !initialized) {
      setTitle(note.title);
      setContent(note.content);
      setActivityId(note.activityId);
      persistedRef.current = {
        id: note.id,
        title: note.title,
        content: note.content,
        activityId: note.activityId,
      };
      setInitialized(true);
    }
  }, [initialized, isNew, note]);

  const isLoading = !notFound && !initialized;

  const doFlush = useCallback(async () => {
    const { repository, sync, untitledLabel } = optionsRef.current;
    const { title, content, activityId } = latestRef.current;
    const persisted = persistedRef.current;
    const trimmedTitle = title.trim();

    if (!persisted.id) {
      if (!trimmedTitle && !content.trim() && activityId === null) return;
      const effectiveTitle =
        trimmedTitle || deriveNoteTitleFromContent(content) || untitledLabel;
      const fields = { title: effectiveTitle, content, activityId };
      setSaveState("saving");
      const created = await repository.createNote(fields);
      persistedRef.current = { id: created.id, ...fields };
      setSaveState("saved");
      setCreatedId(created.id);
      sync();
      return;
    }

    const effectiveTitle =
      trimmedTitle ||
      deriveNoteTitleFromContent(content) ||
      persisted.title ||
      untitledLabel;
    if (
      effectiveTitle === persisted.title &&
      content === persisted.content &&
      activityId === persisted.activityId
    ) {
      return;
    }
    const fields = { title: effectiveTitle, content, activityId };
    setSaveState("saving");
    await repository.updateNote(persisted.id, fields);
    persistedRef.current = { id: persisted.id, ...fields };
    setSaveState("saved");
    sync();
  }, []);

  // 直前の flush（成功/失敗問わず）の完了後に doFlush を実行する。doFlush は
  // 実行時点の latestRef.current を読むため、順番待ちしても最後の入力が保存される。
  const flush = useCallback(() => {
    const run = flushChainRef.current.then(() => doFlush());
    flushChainRef.current = run.catch(() => {});
    return run;
  }, [doFlush]);

  // 入力が止まったら自動保存（初期ロード時は persisted と一致するため no-op）
  useEffect(() => {
    if (!initialized) return;
    const timer = setTimeout(() => {
      void flush();
    }, NOTE_AUTOSAVE_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [initialized, flush, title, content, activityId]);

  // アンマウント時に未保存分を flush する（ベストエフォート）
  useEffect(() => {
    return () => {
      void flush();
    };
  }, [flush]);

  return {
    isLoading,
    notFound,
    title,
    setTitle,
    content,
    setContent,
    activityId,
    setActivityId,
    saveState,
    /** この画面で新規作成したノートの ID。未作成なら null */
    createdId,
    flush,
  };
}
