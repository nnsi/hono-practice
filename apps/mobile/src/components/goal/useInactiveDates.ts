import { useCallback, useState } from "react";

import { createUseInactiveDates } from "@packages/frontend-shared/hooks/useInactiveDates";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useFocusEffect } from "expo-router";

import { getDatabase } from "../../db/database";
import { useLiveQuery } from "../../db/useLiveQuery";

function useShowInactiveDatesEnabled() {
  const [showInactiveDatesEnabled, setShowInactiveDatesEnabled] =
    useState(false);
  useFocusEffect(
    useCallback(() => {
      AsyncStorage.getItem("actiko-v2-settings").then((raw) => {
        if (!raw) return;
        try {
          const s = JSON.parse(raw);
          setShowInactiveDatesEnabled(s.showInactiveDates === true);
        } catch {
          // ignore
        }
      });
    }, []),
  );
  return showInactiveDatesEnabled;
}

function useLogsInRange(
  activityId: string,
  startDate: string,
  endDate: string,
  enabled: boolean,
) {
  return useLiveQuery(["activity_logs"], async () => {
    if (!enabled) return [];
    const db = await getDatabase();
    return db.getAllAsync<{ date: string; quantity: number | null }>(
      `SELECT date, quantity FROM activity_logs
         WHERE activity_id = ? AND date >= ? AND date <= ? AND deleted_at IS NULL`,
      [activityId, startDate, endDate],
    );
  }, [activityId, startDate, endDate, enabled]);
}

export const useInactiveDates = createUseInactiveDates({
  useShowInactiveDatesEnabled,
  useLogsInRange,
});
