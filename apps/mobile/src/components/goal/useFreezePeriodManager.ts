import { useFreezePeriodManager as useSharedFreezePeriodManager } from "@packages/frontend-shared/hooks/useFreezePeriodManager";

import { getDatabase } from "../../db/database";
import { useLiveQuery } from "../../db/useLiveQuery";
import { goalFreezePeriodRepository } from "../../repositories/goalFreezePeriodRepository";
import { syncEngine } from "../../sync/syncEngine";

export function useFreezePeriodManager(goalId: string) {
  const freezePeriods = useLiveQuery(["goal_freeze_periods"], async () => {
    const db = await getDatabase();
    const rows = await db.getAllAsync<{
      id: string;
      start_date: string;
      end_date: string | null;
    }>(
      `SELECT id, start_date, end_date FROM goal_freeze_periods
           WHERE goal_id = ? AND deleted_at IS NULL
           ORDER BY start_date DESC`,
      [goalId],
    );
    return rows.map((row) => ({
      id: row.id,
      startDate: row.start_date,
      endDate: row.end_date,
    }));
  }, [goalId]);

  return useSharedFreezePeriodManager({
    goalId,
    freezePeriods,
    repository: goalFreezePeriodRepository,
    syncGoalFreezePeriods: syncEngine.syncGoalFreezePeriods,
  });
}
