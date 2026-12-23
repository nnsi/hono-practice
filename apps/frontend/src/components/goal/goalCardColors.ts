import type {
  BalanceSign,
  GoalStatus,
} from "@packages/frontend-shared/hooks/useGoalCard";

export const STATUS_BADGE_CLASSES: Record<
  GoalStatus,
  { bg: string; text: string }
> = {
  ended: {
    bg: "bg-gray-200",
    text: "text-gray-600",
  },
  inDebt: {
    bg: "bg-red-100",
    text: "text-red-700",
  },
  onTrack: {
    bg: "bg-green-100",
    text: "text-green-700",
  },
  onPace: {
    bg: "bg-green-50",
    text: "text-green-600",
  },
};

export const BALANCE_TEXT_CLASSES: Record<BalanceSign, string> = {
  positive: "text-blue-600",
  negative: "text-red-600",
  zero: "text-blue-600",
};

/** カード背景の達成率部分の色 */
export const BALANCE_TINT_COLORS: Record<BalanceSign, string> = {
  positive: "rgba(34, 197, 94, 0.2)",
  negative: "rgba(239, 68, 68, 0.2)",
  zero: "rgba(156, 163, 175, 0.2)",
};
