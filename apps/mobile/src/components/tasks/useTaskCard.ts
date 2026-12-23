import { getToday } from "@packages/frontend-shared/utils/dateUtils";
import {
  resolveTaskLinks,
  shouldShowMoveToToday,
} from "@packages/frontend-shared/utils/taskCard";

import { useTaskActivityData } from "./TaskActivityProvider";
import type { TaskItem } from "./types";

export function useTaskCard(
  task: TaskItem,
  archived: boolean,
  onMoveToToday?: () => void,
) {
  const { activityMap, kindMap, iconBlobMap } = useTaskActivityData();
  const { linkedActivity, linkedKind } = resolveTaskLinks(
    task,
    activityMap,
    kindMap,
  );
  const showMoveToToday = shouldShowMoveToToday({
    task,
    archived,
    canMove: !!onMoveToToday,
    today: getToday(),
  });

  return { linkedActivity, linkedKind, iconBlobMap, showMoveToToday };
}
