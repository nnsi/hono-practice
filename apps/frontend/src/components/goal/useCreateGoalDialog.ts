import { useMemo, useState } from "react";

import { createUseCreateGoalDialog } from "@packages/frontend-shared/hooks/useCreateGoalDialog";
import { useTranslation } from "@packages/i18n";

import type { DexieActivity } from "../../db/schema";
import type { CreateGoalPayload } from "./types";

const useCreateGoalDialogBase = createUseCreateGoalDialog<DexieActivity>({
  react: { useState, useMemo },
  useTranslation,
});

export function useCreateGoalDialog(
  activities: DexieActivity[],
  onCreate: (payload: CreateGoalPayload) => Promise<void>,
) {
  const base = useCreateGoalDialogBase(activities, onCreate);
  return {
    ...base,
    handleSubmit: async (e: React.FormEvent) => {
      e.preventDefault();
      return base.handleSubmit();
    },
  };
}
