import type { GoalLine } from "../types/stats";

type GoalInput = {
  id: string;
  activityId: string;
  dailyTargetQuantity: number;
  startDate: string;
  endDate: string | null;
};

type DayjsLike = {
  startOf(unit: string): DayjsLike;
  endOf(unit: string): DayjsLike;
  isBefore(other: unknown): boolean;
  isAfter(other: unknown): boolean;
};

type DayjsFn = (date: string) => DayjsLike;

// biome-ignore lint: i18next TFunction has complex overloads
type TFunc = (...args: any[]) => string;

/**
 * 指定アクティビティに関連するゴールラインを生成する純粋関数。
 * dayjs を DI で受け取ることで、パッケージ側の dayjs 依存を避ける。
 */
export function generateGoalLines(params: {
  activityId: string;
  goals: GoalInput[];
  month: string;
  quantityUnit: string;
  dayjs: DayjsFn;
  t: TFunc;
}): GoalLine[] {
  const { activityId, goals, month, quantityUnit, dayjs, t } = params;

  if (goals.length === 0) return [];

  const monthStart = dayjs(month).startOf("month");
  const monthEnd = dayjs(month).endOf("month");

  const relevant = goals.filter((goal) => {
    if (goal.activityId !== activityId) return false;
    const goalStart = dayjs(goal.startDate);
    const goalEnd = goal.endDate ? dayjs(goal.endDate) : null;
    if (goalEnd?.isBefore(monthStart)) return false;
    if (goalStart.isAfter(monthEnd)) return false;
    return true;
  });

  return relevant.map((goal, i) => ({
    id: goal.id,
    value: goal.dailyTargetQuantity,
    label:
      relevant.length > 1
        ? t("stats:goalLineLabelNumbered", {
            index: i + 1,
            value: goal.dailyTargetQuantity,
            unit: quantityUnit,
          })
        : t("stats:goalLineLabel", {
            value: goal.dailyTargetQuantity,
            unit: quantityUnit,
          }),
    color: "#ff6b6b",
  }));
}
