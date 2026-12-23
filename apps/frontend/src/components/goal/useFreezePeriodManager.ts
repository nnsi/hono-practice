import { useFreezePeriodManager as useSharedFreezePeriodManager } from "@packages/frontend-shared/hooks/useFreezePeriodManager";
import { useLiveQuery } from "dexie-react-hooks";

import { goalFreezePeriodRepository } from "../../db/goalFreezePeriodRepository";
import { db } from "../../db/schema";
import { syncEngine } from "../../sync/syncEngine";

export function useFreezePeriodManager(goalId: string) {
  const freezePeriods = useLiveQuery(
    () =>
      db.goalFreezePeriods
        .where("goalId")
        .equals(goalId)
        .filter((fp) => !fp.deletedAt)
        .toArray(),
    [goalId],
  );

  return useSharedFreezePeriodManager({
    goalId,
    freezePeriods,
    repository: goalFreezePeriodRepository,
    syncGoalFreezePeriods: syncEngine.syncGoalFreezePeriods,
  });
}
