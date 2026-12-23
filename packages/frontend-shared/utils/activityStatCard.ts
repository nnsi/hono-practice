import dayjs from "dayjs";

import type { ChartData, StatsKind } from "../types/stats";
import { getUniqueColorForKind } from "./colorUtils";
import { roundQuantity } from "./statsFormatting";

export type ActivityStatSummary = {
  totalQuantity: number;
  activeDays: number;
  daysInMonth: number;
  avgPerDay: number;
};

function buildKindColors(kinds: StatsKind[]): Record<string, string> {
  const usedColors = new Set<string>();
  const kindColors: Record<string, string> = {};
  for (const kind of kinds) {
    const color = kind.color || getUniqueColorForKind(kind.name, usedColors);
    usedColors.add(color);
    kindColors[kind.name] = color;
  }
  return kindColors;
}

/** 渡した種類だけを値に持つ、日ごとのグラフ用データを作る。 */
export function buildKindsChartData(
  kinds: StatsKind[],
  allDates: string[],
  dateLabel: string,
): ChartData[] {
  return allDates.map((date) => {
    const values: Record<string, number> = {};
    for (const kind of kinds) {
      const quantity = kind.logs
        .filter((l) => dayjs(l.date).format("YYYY-MM-DD") === date)
        .reduce((sum, l) => sum + l.quantity, 0);
      values[kind.name] = roundQuantity(quantity);
    }
    return { date: `${dayjs(date).date()}${dateLabel}`, values };
  });
}

function buildSummary(
  kinds: StatsKind[],
  daysInMonth: number,
): ActivityStatSummary {
  const totalQuantity = kinds.reduce((sum, k) => sum + k.total, 0);
  const activeDays = new Set(
    kinds.flatMap((k) =>
      k.logs.filter((l) => l.quantity > 0).map((l) => l.date),
    ),
  ).size;
  const avgPerDay =
    activeDays > 0 ? roundQuantity(totalQuantity / activeDays) : 0;

  return { totalQuantity, activeDays, daysInMonth, avgPerDay };
}

/** 統計カードの表示に使う値をまとめて計算する。ラベルは翻訳済みの文字列を渡す。 */
export function buildActivityStatCard({
  kinds,
  allDates,
  dateLabel,
  defaultKindName,
}: {
  kinds: StatsKind[];
  allDates: string[];
  dateLabel: string;
  defaultKindName: string;
}) {
  return {
    kindColors: buildKindColors(kinds),
    chartData: buildKindsChartData(kinds, allDates, dateLabel),
    summary: buildSummary(kinds, allDates.length),
    isSingleUnnamedKind:
      kinds.length === 1 && kinds[0].name === defaultKindName,
  };
}
