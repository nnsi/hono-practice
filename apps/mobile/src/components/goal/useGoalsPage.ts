import type { ActivityRecord } from "@packages/domain/activity/activityRecord";
import { createUseGoalsPage } from "@packages/frontend-shared/hooks/useGoalsPage";

import { useActivities } from "../../hooks/useActivities";
import { useGoals } from "../../hooks/useGoals";
import { goalRepository } from "../../repositories/goalRepository";
import { syncEngine } from "../../sync/syncEngine";

export const useGoalsPage = createUseGoalsPage<ActivityRecord>({
  useActivities,
  useGoals,
  goalRepository,
  syncEngine,
});
