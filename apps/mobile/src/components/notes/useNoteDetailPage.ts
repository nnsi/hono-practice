import { useCallback, useState } from "react";

import { useNoteDetail } from "@packages/frontend-shared/hooks/useNoteDetail";
import { useTranslation } from "@packages/i18n";
import { useLocalSearchParams, useRouter } from "expo-router";

import { useLiveQuery } from "../../db/useLiveQuery";
import { useActivities } from "../../hooks/useActivities";
import { noteRepository } from "../../repositories/noteRepository";
import { syncEngine } from "../../sync/syncEngine";

export function useNoteDetailPage() {
  const { noteId } = useLocalSearchParams<{ noteId: string }>();
  const router = useRouter();
  const { activities } = useActivities();
  const { t } = useTranslation("note");

  const isNew = noteId === "new";

  const note = useLiveQuery(
    "notes",
    () =>
      !isNew && noteId
        ? noteRepository.getNoteById(noteId).then((n) => n ?? null)
        : Promise.resolve(undefined),
    [noteId, isNew],
  );

  const {
    createdId: _createdId,
    flush,
    ...detail
  } = useNoteDetail({
    isNew,
    note,
    repository: noteRepository,
    sync: () => {
      syncEngine.syncAll();
    },
    untitledLabel: t("detail.untitled"),
  });
  const [mode, setMode] = useState<"view" | "edit">(isNew ? "edit" : "view");

  const startEditing = useCallback(() => {
    setMode("edit");
  }, []);

  const handleBack = useCallback(async () => {
    await flush();
    router.navigate("/(tabs)/notes");
  }, [flush, router]);

  return { isNew, ...detail, mode, activities, startEditing, handleBack };
}
