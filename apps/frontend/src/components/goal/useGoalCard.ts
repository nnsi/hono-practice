import { useMemo } from "react";

import { createUseGoalCard } from "@packages/frontend-shared/hooks/useGoalCard";
import { createUseInactiveDates } from "@packages/frontend-shared/hooks/useInactiveDates";
import { useTranslation } from "@packages/i18n";
import dayjs from "dayjs";
import { useLiveQuery } from "dexie-react-hooks";

import { db } from "../../db/schema";

function useShowInactiveDatesEnabled() {
  return useMemo(() => {
    try {
      const raw = localStorage.getItem("actiko-v2-settings");
      if (!raw) return false;
      const settings = JSON.parse(raw);
      return settings.showInactiveDates === true;
    } catch {
      return false;
    }
  }, []);
}

function useLogsInRange(
  activityId: string,
  startDate: string,
  endDate: string,
  enabled: boolean,
) {
  return useLiveQuery(() => {
    if (!enabled) return [];
    return db.activityLogs
      .where("date")
      .between(startDate, endDate, true, true)
      .filter((log) => log.activityId === activityId && !log.deletedAt)
      .toArray();
  }, [activityId, startDate, endDate, enabled]);
}

const useInactiveDates = createUseInactiveDates({
  useShowInactiveDatesEnabled,
  useLogsInRange,
});

function useTodayLogCount(activityId: string, today: string) {
  return useLiveQuery(
    () =>
      db.activityLogs
        .where("[date+activityId]")
        .equals([today, activityId])
        .filter((log) => !log.deletedAt)
        .count(),
    [today, activityId],
  );
}

function usePeriodLogs(activityId: string, startDate: string, endDate: string) {
  return useLiveQuery(
    () =>
      db.activityLogs
        .where("date")
        .between(startDate, endDate, true, true)
        .filter((log) => log.activityId === activityId && !log.deletedAt)
        .toArray(),
    [activityId, startDate, endDate],
  );
}

function useFreezePeriods(goalId: string) {
  return useLiveQuery(
    () =>
      db.goalFreezePeriods
        .where("goalId")
        .equals(goalId)
        .filter((fp) => !fp.deletedAt)
        .toArray(),
    [goalId],
  );
}

export const useGoalCard = createUseGoalCard({
  react: { useMemo },
  useTranslation,
  dayjs,
  useTodayLogCount,
  usePeriodLogs,
  useFreezePeriods,
  useInactiveDates,
});
