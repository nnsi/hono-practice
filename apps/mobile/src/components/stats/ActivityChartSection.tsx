import { getVisibleKindsForCharts } from "@packages/frontend-shared/hooks/getVisibleKindsForCharts";
import type {
  ActivityStat,
  ChartData,
  GoalLine,
} from "@packages/frontend-shared/types/stats";
import { buildKindsChartData } from "@packages/frontend-shared/utils/activityStatCard";
import { DEFAULT_BAR_COLOR } from "@packages/frontend-shared/utils/colorUtils";
import { formatQuantityWithUnit } from "@packages/frontend-shared/utils/statsFormatting";
import { useTranslation } from "@packages/i18n";
import { Text, View } from "react-native";

import { ActivityChart } from "./ActivityChart";

type ActivityChartSectionProps = {
  stat: ActivityStat;
  chartData: ChartData[];
  allDates: string[];
  kindColors: Record<string, string>;
  isSingleUnnamedKind: boolean;
  goalLines: GoalLine[];
};

export function ActivityChartSection({
  stat,
  chartData,
  allDates,
  kindColors,
  isSingleUnnamedKind,
  goalLines,
}: ActivityChartSectionProps) {
  const { t } = useTranslation("stats");
  const visibleKinds = getVisibleKindsForCharts(stat);

  if (visibleKinds.length === 0) return null;

  if (stat.showCombinedStats) {
    return (
      <ActivityChart
        data={chartData}
        dataKeys={visibleKinds.map((k) => ({
          name: k.name,
          color: kindColors[k.name],
        }))}
        stackId="a"
        showLegend={!isSingleUnnamedKind}
        goalLines={goalLines}
      />
    );
  }

  if (visibleKinds.length === 1) {
    return (
      <ActivityChart
        data={chartData}
        dataKeys={[
          {
            name: visibleKinds[0].name,
            color: kindColors[visibleKinds[0].name] || DEFAULT_BAR_COLOR,
          },
        ]}
        showLegend={false}
        goalLines={goalLines}
      />
    );
  }

  return (
    <View className="gap-4">
      {visibleKinds.map((kind) => {
        const kindData = buildKindsChartData([kind], allDates, t("dateLabel"));
        return (
          <View key={kind.id || kind.name}>
            <Text className="font-semibold text-sm mb-1 px-1 text-gray-900 dark:text-gray-100">
              {kind.name}
              <Text className="text-gray-400 dark:text-gray-500 font-normal">
                {" "}
                ({t("kindTotalLabel")}{" "}
                {formatQuantityWithUnit(kind.total, stat.quantityUnit, t)})
              </Text>
            </Text>
            <ActivityChart
              data={kindData}
              dataKeys={[
                {
                  name: kind.name,
                  color: kindColors[kind.name] || DEFAULT_BAR_COLOR,
                },
              ]}
              height={200}
              showLegend={false}
              goalLines={goalLines}
            />
          </View>
        );
      })}
    </View>
  );
}
