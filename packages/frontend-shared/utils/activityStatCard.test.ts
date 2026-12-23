import { describe, expect, it } from "vitest";

import type { StatsKind } from "../types/stats";
import { buildActivityStatCard, buildKindsChartData } from "./activityStatCard";
import { COLOR_PALETTE } from "./colorUtils";

const allDates = ["2026-09-01", "2026-09-02", "2026-09-03"];

const morning: StatsKind = {
  id: "morning",
  name: "朝",
  color: "#112233",
  total: 3.3,
  logs: [
    { date: "2026-09-01", quantity: 0.1 },
    { date: "2026-09-01", quantity: 0.2 },
    { date: "2026-09-03", quantity: 3 },
  ],
};
const night: StatsKind = {
  id: "night",
  name: "夜",
  color: null,
  total: 2,
  logs: [
    { date: "2026-09-02", quantity: 0 },
    { date: "2026-09-03", quantity: 2 },
  ],
};
const unnamed: StatsKind = {
  id: null,
  name: "未指定",
  color: null,
  total: 0,
  logs: [],
};

const build = (kinds: StatsKind[]) =>
  buildActivityStatCard({
    kinds,
    allDates,
    dateLabel: "日",
    defaultKindName: "未指定",
  });

describe("buildActivityStatCard", () => {
  it("複数の種類を日ごとに合計し、ログの無い日は 0 にする", () => {
    expect(build([morning, night]).chartData).toEqual([
      { date: "1日", values: { 朝: 0.3, 夜: 0 } },
      { date: "2日", values: { 朝: 0, 夜: 0 } },
      { date: "3日", values: { 朝: 3, 夜: 2 } },
    ]);
  });

  it("量が 0 より大きいログのある日だけを、種類をまたいで重複なく数える", () => {
    expect(build([morning, night]).summary).toEqual({
      totalQuantity: 5.3,
      activeDays: 2,
      daysInMonth: 3,
      avgPerDay: 2.7,
    });
  });

  it("ログが無ければ平均は 0 になる", () => {
    expect(build([unnamed]).summary).toEqual({
      totalQuantity: 0,
      activeDays: 0,
      daysInMonth: 3,
      avgPerDay: 0,
    });
  });

  it("指定された色を使い、指定が無い種類にはパレットの色を割り当てる", () => {
    const { kindColors } = build([morning, night]);
    expect(kindColors.朝).toBe("#112233");
    expect(COLOR_PALETTE).toContain(kindColors.夜);
  });

  it("色の指定が無い種類は、先に使われた色を避ける", () => {
    const preferred = build([night]).kindColors.夜;
    const { kindColors } = build([{ ...morning, color: preferred }, night]);
    expect(kindColors.朝).toBe(preferred);
    expect(COLOR_PALETTE).toContain(kindColors.夜);
    expect(kindColors.夜).not.toBe(preferred);
  });

  it("既定の名前の種類が 1 つだけのときに isSingleUnnamedKind になる", () => {
    expect(build([unnamed]).isSingleUnnamedKind).toBe(true);
    expect(build([morning]).isSingleUnnamedKind).toBe(false);
    expect(build([morning, unnamed]).isSingleUnnamedKind).toBe(false);
    expect(build([]).isSingleUnnamedKind).toBe(false);
  });
});

describe("buildKindsChartData", () => {
  it("渡した種類の値だけを持ち、空の日付ラベルも使える", () => {
    expect(buildKindsChartData([night], allDates, "")).toEqual([
      { date: "1", values: { 夜: 0 } },
      { date: "2", values: { 夜: 0 } },
      { date: "3", values: { 夜: 2 } },
    ]);
  });
});
