import { useMemo } from "react";

import type { ActivityStat } from "@packages/frontend-shared/types/stats";
import { buildActivityStatCard } from "@packages/frontend-shared/utils/activityStatCard";
import { useTranslation } from "@packages/i18n";

export function useActivityStatCard(stat: ActivityStat, allDates: string[]) {
  const { t } = useTranslation("stats");

  const card = useMemo(
    () =>
      buildActivityStatCard({
        kinds: stat.kinds,
        allDates,
        dateLabel: t("dateLabel"),
        defaultKindName: t("defaultKind"),
      }),
    [stat.kinds, allDates, t],
  );

  return { t, ...card };
}
