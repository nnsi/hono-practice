import { createUseTaskSchedulesTab } from "@packages/frontend-shared/hooks/useTaskSchedulesTab";

import { useAllTaskSchedules } from "../../hooks/useTasks";
import { taskScheduleRepository } from "../../repositories/taskScheduleRepository";
import { syncEngine } from "../../sync/syncEngine";

export const useTaskSchedulesTab = createUseTaskSchedulesTab({
  useAllTaskSchedules,
  taskScheduleRepository,
  syncEngine,
});
