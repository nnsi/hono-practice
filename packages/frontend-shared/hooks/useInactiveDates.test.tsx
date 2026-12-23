import { renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import type { GoalForCard } from "./useGoalCard";
import { createUseInactiveDates } from "./useInactiveDates";

type Log = { date: string; quantity: number | null };

const baseGoal: GoalForCard = {
  id: "goal-1",
  activityId: "activity-1",
  dailyTargetQuantity: 1,
  startDate: "2026-01-01",
  endDate: null,
  isActive: true,
};

function setup({
  goal = baseGoal,
  today,
  logs = [],
  enabled = true,
}: {
  goal?: GoalForCard;
  today: string;
  logs?: Log[];
  enabled?: boolean;
}) {
  const useLogsInRange = vi.fn(
    (_activityId: string, start: string, end: string, isEnabled: boolean) =>
      isEnabled
        ? logs.filter((l) => l.date >= start && l.date <= end)
        : undefined,
  );
  const useInactiveDates = createUseInactiveDates({
    useShowInactiveDatesEnabled: () => enabled,
    useLogsInRange,
  });
  const view = renderHook((props) => useInactiveDates(goal, props.today), {
    initialProps: { today },
  });
  return { ...view, useLogsInRange };
}

describe("createUseInactiveDates", () => {
  it("月初から today までのうち、記録の無い日を返す", () => {
    const { result, useLogsInRange } = setup({
      today: "2026-05-04",
      logs: [
        { date: "2026-05-02", quantity: 1 },
        { date: "2026-05-03", quantity: 0 },
      ],
    });

    expect(useLogsInRange).toHaveBeenLastCalledWith(
      "activity-1",
      "2026-05-01",
      "2026-05-04",
      true,
    );
    expect(result.current).toEqual({
      showInactiveDatesEnabled: true,
      inactiveDates: ["2026-05-01", "2026-05-03", "2026-05-04"],
    });
  });

  it.each([
    { name: "通常の月", before: "2026-05-31", after: "2026-06-02" },
    { name: "うるう年の2月", before: "2028-02-29", after: "2028-03-02" },
    { name: "年またぎ", before: "2026-12-31", after: "2027-01-02" },
  ])("マウントしたまま today が翌月に変わると対象期間も翌月になる: $name", ({
    before,
    after,
  }) => {
    const { result, rerender, useLogsInRange } = setup({ today: before });
    const oldMonth = before.slice(0, 7);
    const newMonth = after.slice(0, 7);

    expect(useLogsInRange).toHaveBeenLastCalledWith(
      "activity-1",
      `${oldMonth}-01`,
      before,
      true,
    );
    expect(result.current.inactiveDates.at(0)).toBe(`${oldMonth}-01`);
    expect(result.current.inactiveDates.at(-1)).toBe(before);

    rerender({ today: after });

    expect(useLogsInRange).toHaveBeenLastCalledWith(
      "activity-1",
      `${newMonth}-01`,
      after,
      true,
    );
    expect(result.current.inactiveDates).toEqual([`${newMonth}-01`, after]);
  });

  it("目標の開始日が月の途中なら、開始日より前は含めない", () => {
    const { result, useLogsInRange } = setup({
      goal: { ...baseGoal, startDate: "2026-05-10" },
      today: "2026-05-12",
    });

    expect(useLogsInRange).toHaveBeenLastCalledWith(
      "activity-1",
      "2026-05-10",
      "2026-05-12",
      true,
    );
    expect(result.current.inactiveDates).toEqual([
      "2026-05-10",
      "2026-05-11",
      "2026-05-12",
    ]);
  });

  it("目標の終了日が月の途中で過ぎていれば、終了日より後は含めない", () => {
    const { result, useLogsInRange } = setup({
      goal: { ...baseGoal, endDate: "2026-05-03" },
      today: "2026-05-20",
    });

    expect(useLogsInRange).toHaveBeenLastCalledWith(
      "activity-1",
      "2026-05-01",
      "2026-05-03",
      true,
    );
    expect(result.current.inactiveDates).toEqual([
      "2026-05-01",
      "2026-05-02",
      "2026-05-03",
    ]);
  });

  it("終了日が today より後なら today までにする", () => {
    const { result } = setup({
      goal: { ...baseGoal, endDate: "2026-05-20" },
      today: "2026-05-02",
    });

    expect(result.current.inactiveDates).toEqual(["2026-05-01", "2026-05-02"]);
  });

  it("前の月に終わった目標は空を返す", () => {
    const { result } = setup({
      goal: { ...baseGoal, endDate: "2026-04-20" },
      today: "2026-05-02",
    });

    expect(result.current.inactiveDates).toEqual([]);
  });

  it("設定がオフなら空を返し、ログの取得も無効にする", () => {
    const { result, useLogsInRange } = setup({
      today: "2026-05-04",
      enabled: false,
    });

    expect(result.current).toEqual({
      showInactiveDatesEnabled: false,
      inactiveDates: [],
    });
    expect(useLogsInRange.mock.calls.every((call) => call[3] === false)).toBe(
      true,
    );
  });

  it("ログの読み込みが終わるまでは空を返す", () => {
    const useInactiveDates = createUseInactiveDates({
      useShowInactiveDatesEnabled: () => true,
      useLogsInRange: () => undefined,
    });
    const { result } = renderHook(() =>
      useInactiveDates(baseGoal, "2026-05-04"),
    );

    expect(result.current).toEqual({
      showInactiveDatesEnabled: true,
      inactiveDates: [],
    });
  });
});
