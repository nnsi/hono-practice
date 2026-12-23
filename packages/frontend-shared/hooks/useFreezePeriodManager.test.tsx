import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  type FreezePeriodRow,
  isFreezePeriodActive,
  useFreezePeriodManager,
} from "./useFreezePeriodManager";

const TODAY = "2026-03-01";

function setup(freezePeriods?: FreezePeriodRow[]) {
  const repository = {
    createGoalFreezePeriod: vi.fn().mockResolvedValue(undefined),
    updateGoalFreezePeriod: vi.fn().mockResolvedValue(undefined),
    softDeleteGoalFreezePeriod: vi.fn().mockResolvedValue(undefined),
  };
  const syncGoalFreezePeriods = vi.fn();
  const { result } = renderHook(() =>
    useFreezePeriodManager({
      goalId: "goal-1",
      freezePeriods,
      repository,
      syncGoalFreezePeriods,
    }),
  );
  return { result, repository, syncGoalFreezePeriods };
}

function deferred() {
  let resolve: () => void = () => {};
  const promise = new Promise<void>((r) => {
    resolve = r;
  });
  return { promise, resolve };
}

describe("useFreezePeriodManager", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(`${TODAY}T10:00:00`));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("読み込み前は null、読み込み後は開始日の新しい順で有効な期間を返す", () => {
    expect(setup().result.current.sorted).toBeNull();

    const { result } = setup([
      { id: "old", startDate: "2026-01-01", endDate: "2026-01-05" },
      { id: "future", startDate: "2026-03-10", endDate: null },
      { id: "active", startDate: "2026-02-20", endDate: null },
    ]);
    expect(result.current.sorted?.map((p) => p.id)).toEqual([
      "future",
      "active",
      "old",
    ]);
    expect(result.current.activePeriod?.id).toBe("active");
  });

  it.each([
    [TODAY, null, true],
    [TODAY, TODAY, true],
    ["2026-02-01", TODAY, true],
    ["2026-02-01", "2026-02-28", false],
    ["2026-03-02", null, false],
  ])("期間 %s - %s の有効判定は %s", (startDate, endDate, expected) => {
    expect(isFreezePeriodActive({ startDate, endDate }, TODAY)).toBe(expected);
  });

  it.each([
    "handleFreezeToday",
    "handleFreezeWithDates",
  ] as const)("%s を保存の完了前に 2 回呼んでも作成は 1 回だけ", async (handler) => {
    const { result, repository, syncGoalFreezePeriods } = setup([]);
    const save = deferred();
    repository.createGoalFreezePeriod.mockReturnValue(save.promise);

    // 同じ描画のハンドラを続けて呼ぶ (busy の state はまだ反映されていない)
    let calls: Promise<void>[] = [];
    act(() => {
      const handle = result.current[handler];
      calls = [handle(), handle()];
    });
    expect(result.current.busy).toBe(true);

    // 再描画後のハンドラ、別の停止操作も同じ排他にかかる
    await act(async () => {
      await result.current.handleFreezeToday();
      await result.current.handleFreezeWithDates();
    });
    expect(repository.createGoalFreezePeriod).toHaveBeenCalledTimes(1);
    expect(syncGoalFreezePeriods).not.toHaveBeenCalled();

    await act(async () => {
      save.resolve();
      await Promise.all(calls);
    });
    expect(repository.createGoalFreezePeriod).toHaveBeenCalledTimes(1);
    expect(syncGoalFreezePeriods).toHaveBeenCalledTimes(1);
    expect(result.current.busy).toBe(false);
  });

  it("日付指定の停止は入力値で作成し、フォームを初期化する", async () => {
    const { result, repository } = setup([]);
    act(() => {
      result.current.setShowForm(true);
      result.current.setStartDate("2026-03-05");
      result.current.setEndDate("2026-03-08");
    });
    await act(() => result.current.handleFreezeWithDates());

    expect(repository.createGoalFreezePeriod).toHaveBeenCalledWith({
      goalId: "goal-1",
      startDate: "2026-03-05",
      endDate: "2026-03-08",
    });
    expect(result.current.showForm).toBe(false);
    expect(result.current.startDate).toBe(TODAY);
    expect(result.current.endDate).toBeNull();
  });

  it("今日始めた停止の再開は削除になる", async () => {
    const { result, repository, syncGoalFreezePeriods } = setup([
      { id: "p1", startDate: TODAY, endDate: null },
    ]);
    await act(() => result.current.handleResume());

    expect(repository.softDeleteGoalFreezePeriod).toHaveBeenCalledWith("p1");
    expect(repository.updateGoalFreezePeriod).not.toHaveBeenCalled();
    expect(syncGoalFreezePeriods).toHaveBeenCalledTimes(1);
  });

  it.each([
    "2026-02-28",
    "2026-02-01",
  ])("%s に始めた停止の再開は終了日が前日になる", async (startDate) => {
    const { result, repository } = setup([
      { id: "p1", startDate, endDate: null },
    ]);
    await act(() => result.current.handleResume());

    expect(repository.updateGoalFreezePeriod).toHaveBeenCalledWith("p1", {
      endDate: "2026-02-28",
    });
    expect(repository.softDeleteGoalFreezePeriod).not.toHaveBeenCalled();
  });

  it("有効な停止が無ければ再開は何もしない", async () => {
    const { result, repository, syncGoalFreezePeriods } = setup([]);
    await act(() => result.current.handleResume());

    expect(repository.updateGoalFreezePeriod).not.toHaveBeenCalled();
    expect(repository.softDeleteGoalFreezePeriod).not.toHaveBeenCalled();
    expect(syncGoalFreezePeriods).not.toHaveBeenCalled();
  });

  it("削除すると確認状態を解除する", async () => {
    const { result, repository } = setup([
      { id: "p1", startDate: "2026-01-01", endDate: "2026-01-02" },
    ]);
    act(() => result.current.setDeletingId("p1"));
    await act(() => result.current.handleDelete("p1"));

    expect(repository.softDeleteGoalFreezePeriod).toHaveBeenCalledWith("p1");
    expect(result.current.deletingId).toBeNull();
  });

  it("保存が失敗しても入力を保ち、もう一度操作できる", async () => {
    const { result, repository, syncGoalFreezePeriods } = setup([]);
    repository.createGoalFreezePeriod.mockRejectedValueOnce(new Error("fail"));
    act(() => {
      result.current.setShowForm(true);
      result.current.setEndDate("2026-03-08");
    });

    await act(async () => {
      await expect(result.current.handleFreezeWithDates()).rejects.toThrow(
        "fail",
      );
    });
    expect(result.current.busy).toBe(false);
    expect(result.current.showForm).toBe(true);
    expect(result.current.endDate).toBe("2026-03-08");
    expect(syncGoalFreezePeriods).not.toHaveBeenCalled();

    await act(() => result.current.handleFreezeWithDates());
    expect(repository.createGoalFreezePeriod).toHaveBeenCalledTimes(2);
    expect(syncGoalFreezePeriods).toHaveBeenCalledTimes(1);
    expect(result.current.showForm).toBe(false);
  });
});
