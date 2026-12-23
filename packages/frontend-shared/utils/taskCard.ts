import type { TaskItem } from "@packages/domain/task/types";

type LinkableKind = { activityId: string; deletedAt?: string | null };

/**
 * タスクに紐づくアクティビティと種類を求める。
 * 削除済みの種類と、別のアクティビティに属する種類は紐づけない。
 */
export function resolveTaskLinks<TActivity, TKind extends LinkableKind>(
  task: Pick<TaskItem, "activityId" | "activityKindId">,
  activityMap: ReadonlyMap<string, TActivity>,
  kindMap: ReadonlyMap<string, TKind>,
): { linkedActivity: TActivity | null; linkedKind: TKind | null } {
  if (!task.activityId) return { linkedActivity: null, linkedKind: null };

  const linkedActivity = activityMap.get(task.activityId) ?? null;
  const kind = task.activityKindId
    ? kindMap.get(task.activityKindId)
    : undefined;
  const linkedKind =
    kind && !kind.deletedAt && kind.activityId === task.activityId
      ? kind
      : null;

  return { linkedActivity, linkedKind };
}

/** 「今日に移動」を出せるタスクか。移動の操作を受け付けるかは呼び出し側で canMove に渡す。 */
export function shouldShowMoveToToday({
  task,
  archived,
  canMove,
  today,
}: {
  task: Pick<TaskItem, "doneDate" | "startDate">;
  archived: boolean;
  canMove: boolean;
  today: string;
}): boolean {
  return canMove && !archived && !task.doneDate && task.startDate !== today;
}
