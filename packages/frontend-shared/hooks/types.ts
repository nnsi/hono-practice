import type { SyncStatus } from "@packages/domain/sync/syncableRecord";

/**
 * Activity最小型（DexieActivity / ActivityRecord の両方が満たす）
 */
export type ActivityBase = {
  id: string;
  name: string;
  emoji: string;
  quantityUnit: string;
  recordingMode: string;
  recordingModeConfig?: string | null;
};

/**
 * ActivityLog最小型
 */
export type ActivityLogBase = {
  id: string;
  activityId: string;
  activityKindId: string | null;
  quantity: number | null;
  memo: string;
  date: string;
  time: string | null;
  _syncStatus?: SyncStatus;
};

/**
 * IconBlob最小型（activityId だけあれば Map のキーに使える）
 */
export type IconBlobBase = {
  activityId: string;
};

/**
 * Goal型（frontend / mobile で完全同一）
 */
import type { DayTargets } from "@packages/domain/goal/dayTargets";

export type Goal = {
  id: string;
  userId: string;
  activityId: string;
  dailyTargetQuantity: number;
  dayTargets: DayTargets | null;
  startDate: string;
  endDate: string | null;
  isActive: boolean;
  description: string;
  debtCap: number | null;
  currentBalance: number;
  totalTarget: number;
  totalActual: number;
  createdAt: string;
  updatedAt: string;
};

export type CreateGoalPayload = {
  activityId: string;
  dailyTargetQuantity: number;
  dayTargets?: DayTargets | null;
  startDate: string;
  endDate?: string;
  debtCap?: number | null;
};

export type UpdateGoalPayload = {
  dailyTargetQuantity?: number;
  dayTargets?: DayTargets | null;
  startDate?: string;
  endDate?: string | null;
  isActive?: boolean;
  debtCap?: number | null;
};

/**
 * Daily ページのタスク最小型
 */
export type DailyTask = {
  id: string;
  activityId: string | null;
  activityKindId: string | null;
  quantity: number | null;
  title: string;
  doneDate: string | null;
  memo: string;
  startDate: string | null;
  dueDate: string | null;
  _syncStatus?: SyncStatus;
  /** 由来スケジュール id。仮想タスクと、実体化済みの実 Task 行の両方が持つ（リピートアイコン表示用） */
  scheduleId?: string | null;
  /** スケジュール由来の仮想タスク（Task 行はまだ無い）。完了時に実体化される */
  isVirtual?: boolean;
};

/**
 * ActivityKind最小型
 */
export type ActivityKindBase = {
  id: string;
  activityId: string;
  name: string;
  deletedAt: string | null;
};
