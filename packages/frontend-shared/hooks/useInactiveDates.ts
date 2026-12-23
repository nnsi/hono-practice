import { useMemo } from "react";

import { getInactiveDates } from "@packages/domain/goal/goalStats";

import { getEndOfMonth, getStartOfMonth } from "../utils/dateUtils";
import type { GoalForCard } from "./useGoalCard";

type UseInactiveDatesDeps = {
  /** 設定 showInactiveDates を返すフック */
  useShowInactiveDatesEnabled: () => boolean;
  /** 期間内のログを返すフック。enabled が false の間は取得しない */
  useLogsInRange: (
    activityId: string,
    startDate: string,
    endDate: string,
    enabled: boolean,
  ) => { date: string; quantity: number | null }[] | undefined;
};

export function createUseInactiveDates(deps: UseInactiveDatesDeps) {
  const { useShowInactiveDatesEnabled, useLogsInRange } = deps;

  return function useInactiveDates(goal: GoalForCard, today: string) {
    const showInactiveDatesEnabled = useShowInactiveDatesEnabled();

    // Why: 月初・月末は必ず today から導出する。マウント時の月に固定すると、
    // 画面を開いたまま月をまたいだときに前の月の範囲を見続ける（BUG-11）。
    const monthStart = getStartOfMonth(today);
    const monthEnd = getEndOfMonth(today);
    const effectiveStart =
      goal.startDate > monthStart ? goal.startDate : monthStart;
    const periodEnd =
      goal.endDate && goal.endDate < monthEnd ? goal.endDate : monthEnd;
    const effectiveEnd = periodEnd > today ? today : periodEnd;

    const logs = useLogsInRange(
      goal.activityId,
      effectiveStart,
      effectiveEnd,
      showInactiveDatesEnabled,
    );

    const inactiveDates = useMemo(() => {
      if (!showInactiveDatesEnabled || !logs) return [];
      return getInactiveDates(
        { ...goal, startDate: effectiveStart, endDate: effectiveEnd },
        logs,
        today,
      );
    }, [
      showInactiveDatesEnabled,
      logs,
      effectiveStart,
      effectiveEnd,
      goal,
      today,
    ]);

    return { showInactiveDatesEnabled, inactiveDates };
  };
}
