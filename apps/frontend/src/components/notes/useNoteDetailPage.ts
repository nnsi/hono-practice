import { useCallback, useEffect, useRef } from "react";

import { useNoteDetail } from "@packages/frontend-shared/hooks/useNoteDetail";
import { useTranslation } from "@packages/i18n";
import { useNavigate, useParams } from "@tanstack/react-router";
import { useLiveQuery } from "dexie-react-hooks";

import { noteRepository } from "../../db/noteRepository";
import { useActivities } from "../../hooks/useActivities";
import { syncEngine } from "../../sync/syncEngine";

export function useNoteDetailPage() {
  const { noteId } = useParams({ from: "/notes_/$noteId" });
  const navigate = useNavigate();
  const { activities } = useActivities();
  const { t } = useTranslation("note");

  const isNew = noteId === "new";

  const note = useLiveQuery(
    () =>
      !isNew
        ? noteRepository.getNoteById(noteId).then((n) => n ?? null)
        : undefined,
    [noteId, isNew],
  );

  const { createdId, flush, ...detail } = useNoteDetail({
    isNew,
    note,
    repository: noteRepository,
    sync: () => {
      syncEngine.syncNotes();
    },
    untitledLabel: t("detail.untitled"),
  });
  const leavingRef = useRef(false);

  // 新規ノート作成後は URL を実 ID に置き換える（リロードしても編集を継続できる）。
  // 一覧へ戻る途中の flush では置換しない（戻るナビゲーションを上書きしてしまうため）
  useEffect(() => {
    if (!createdId || !isNew || leavingRef.current) return;
    navigate({
      to: "/notes/$noteId",
      params: { noteId: createdId },
      replace: true,
    });
  }, [createdId, isNew, navigate]);

  // タブを閉じる・切り替える時に未保存分を flush する（アンマウント時は共有フックが行う）
  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.visibilityState === "hidden") void flush();
    };
    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [flush]);

  const handleBack = useCallback(async () => {
    leavingRef.current = true;
    await flush();
    navigate({ to: "/notes" });
  }, [flush, navigate]);

  return { isNew, ...detail, activities, handleBack };
}
