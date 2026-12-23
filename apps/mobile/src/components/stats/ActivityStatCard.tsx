import { useMemo, useState } from "react";

import { getVisibleKindsForCharts } from "@packages/frontend-shared/hooks/getVisibleKindsForCharts";
import type {
  ActivityStat,
  GoalLine,
} from "@packages/frontend-shared/types/stats";
import { buildActivityStatCard } from "@packages/frontend-shared/utils/activityStatCard";
import { formatQuantityWithUnit } from "@packages/frontend-shared/utils/statsFormatting";
import { useTranslation } from "@packages/i18n";
import { Text, View } from "react-native";

import { ActivityChartSection } from "./ActivityChartSection";
import { SummarySection } from "./SummarySection";
import { SummaryTable } from "./SummaryTable";

export function ActivityStatCard({
  stat,
  allDates,
  month,
  goalLines,
}: {
  stat: ActivityStat;
  allDates: string[];
  month: string;
  goalLines: GoalLine[];
}) {
  const { t } = useTranslation("stats");

  const { kindColors, chartData, summary, isSingleUnnamedKind } = useMemo(
    () =>
      buildActivityStatCard({
        kinds: stat.kinds,
        allDates,
        dateLabel: t("dateLabel"),
        defaultKindName: t("defaultKind"),
      }),
    [stat.kinds, allDates, t],
  );

  const [containerWidth, setContainerWidth] = useState(0);
  const gap = 8;
  const numColumns = 3;
  const kindCardWidth = Math.floor(
    (containerWidth - gap * (numColumns - 1)) / numColumns,
  );

  const hasVisibleChart = getVisibleKindsForCharts(stat).length > 0;

  return (
    <View className="border border-gray-200 dark:border-gray-700 rounded-xl overflow-hidden bg-gray-50 dark:bg-gray-800">
      {/* Activity header */}
      <View className="px-4 py-3 bg-white dark:bg-gray-800 border-b border-gray-200 dark:border-gray-700">
        <Text className="text-lg font-bold text-gray-900 dark:text-gray-100">
          {stat.name}
          {stat.showCombinedStats && stat.total != null && (
            <Text className="text-sm font-normal text-gray-500 dark:text-gray-400">
              {"  "}
              {t("kindTotalLabel")}{" "}
              {formatQuantityWithUnit(stat.total, stat.quantityUnit, t)}
            </Text>
          )}
        </Text>
      </View>

      {/* Kind summary cards */}
      {!isSingleUnnamedKind && (
        <View className="px-4 pt-3">
          <View
            className="flex-row flex-wrap"
            style={{ gap }}
            onLayout={(e) => setContainerWidth(e.nativeEvent.layout.width)}
          >
            {stat.kinds.map((kind) => (
              <View
                key={kind.id || kind.name}
                className="bg-white dark:bg-gray-800 rounded-lg p-3 border border-gray-200 dark:border-gray-700"
                style={{ width: kindCardWidth }}
              >
                <Text
                  className="text-xs text-gray-500 dark:text-gray-400 mb-0.5"
                  numberOfLines={1}
                >
                  {kind.name}
                </Text>
                <Text
                  className="text-xs font-bold"
                  style={{ color: kindColors[kind.name] }}
                >
                  {formatQuantityWithUnit(kind.total, stat.quantityUnit, t)}
                </Text>
              </View>
            ))}
            {stat.kinds.length % numColumns !== 0 &&
              [...Array(numColumns - (stat.kinds.length % numColumns))].map(
                (_, i) => (
                  // biome-ignore lint/suspicious/noArrayIndexKey: static spacers
                  <View key={`spacer-${i}`} style={{ width: kindCardWidth }} />
                ),
              )}
          </View>
        </View>
      )}

      {/* Chart */}
      {hasVisibleChart && (
        <View className="p-4">
          <ActivityChartSection
            stat={stat}
            chartData={chartData}
            allDates={allDates}
            kindColors={kindColors}
            isSingleUnnamedKind={isSingleUnnamedKind}
            goalLines={goalLines}
          />
        </View>
      )}

      {/* Summary */}
      <SummarySection summary={summary} quantityUnit={stat.quantityUnit} />

      {/* Collapsible daily/weekly table */}
      <SummaryTable
        quantityUnit={stat.quantityUnit}
        data={chartData}
        kinds={stat.kinds}
        kindColors={kindColors}
        month={month}
      />
    </View>
  );
}
