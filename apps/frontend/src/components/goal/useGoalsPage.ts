import { createUseGoalsPage } from "@packages/frontend-shared/hooks/useGoalsPage";

import { goalRepository } from "../../db/goalRepository";
import type { DexieActivity } from "../../db/schema";
import { useActivities } from "../../hooks/useActivities";
import { useGoals } from "../../hooks/useGoals";
import { syncEngine } from "../../sync/syncEngine";

export const useGoalsPage = createUseGoalsPage<DexieActivity>({
  useActivities,
  useGoals,
  goalRepository,
  syncEngine,
});
