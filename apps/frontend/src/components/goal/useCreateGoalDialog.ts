import { useCreateGoalDialog as useCreateGoalDialogBase } from "@packages/frontend-shared/hooks/useCreateGoalDialog";

import type { DexieActivity } from "../../db/schema";
import type { CreateGoalPayload } from "./types";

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
