import type {
  BalanceSign,
  GoalStatus,
} from "@packages/frontend-shared/hooks/useGoalCard";

export const STATUS_BADGE_CLASSES: Record<
  GoalStatus,
  { bg: string; text: string }
> = {
  ended: {
    bg: "bg-gray-200 dark:bg-gray-700",
    text: "text-gray-600 dark:text-gray-400",
  },
  inDebt: {
    bg: "bg-red-100 dark:bg-red-900/30",
    text: "text-red-700 dark:text-red-400",
  },
  onTrack: {
    bg: "bg-green-100 dark:bg-green-900/40",
    text: "text-green-700 dark:text-green-400",
  },
  onPace: {
    bg: "bg-green-50 dark:bg-green-900/20",
    text: "text-green-600 dark:text-green-400",
  },
};

export const BALANCE_TEXT_CLASSES: Record<BalanceSign, string> = {
  positive: "text-blue-600 dark:text-blue-400",
  negative: "text-red-600 dark:text-red-400",
  zero: "text-blue-600 dark:text-blue-400",
};

/** カード背景の達成率部分の色。半透明なのでライト・ダーク共通 */
export const BALANCE_TINT_COLORS: Record<BalanceSign, string> = {
  positive: "rgba(34, 197, 94, 0.2)",
  negative: "rgba(239, 68, 68, 0.2)",
  zero: "rgba(156, 163, 175, 0.2)",
};
