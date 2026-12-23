import { useMemo, useRef, useState } from "react";

import type { FreezePeriod } from "@packages/domain/goal/goalBalance";

import type { GoalFreezePeriodRepository } from "../repositories/goalFreezePeriodRepositoryLogic";
import { addDays, getToday } from "../utils/dateUtils";

export type FreezePeriodRow = FreezePeriod & { id: string };

export type UseFreezePeriodManagerOptions<T extends FreezePeriodRow> = {
  goalId: string;
  /** 購読中の期間一覧。読み込み前は undefined */
  freezePeriods: T[] | undefined;
  repository: Pick<
    GoalFreezePeriodRepository,
    | "createGoalFreezePeriod"
    | "updateGoalFreezePeriod"
    | "softDeleteGoalFreezePeriod"
  >;
  syncGoalFreezePeriods: () => void;
};

export function isFreezePeriodActive(
  period: FreezePeriod,
  today: string,
): boolean {
  return (
    period.startDate <= today &&
    (period.endDate == null || period.endDate >= today)
  );
}

export function useFreezePeriodManager<T extends FreezePeriodRow>({
  goalId,
  freezePeriods,
  repository,
  syncGoalFreezePeriods,
}: UseFreezePeriodManagerOptions<T>) {
  const today = getToday();
  const [busy, setBusy] = useState(false);
  // Why: state の反映は次の描画まで遅れるため、同じ描画の間に続けて押された
  // 2 回目は busy では止められない。同期的に読める ref で排他する。
  const busyRef = useRef(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [startDate, setStartDate] = useState(today);
  const [endDate, setEndDate] = useState<string | null>(null);

  /** 開始日の新しい順。読み込み前は null */
  const sorted = useMemo(
    () =>
      freezePeriods
        ? [...freezePeriods].sort((a, b) =>
            b.startDate.localeCompare(a.startDate),
          )
        : null,
    [freezePeriods],
  );

  const activePeriod = sorted?.find((fp) => isFreezePeriodActive(fp, today));

  const runExclusive = async (operation: () => Promise<void>) => {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    try {
      await operation();
      syncGoalFreezePeriods();
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };

  const closeForm = () => {
    setShowForm(false);
    setStartDate(getToday());
    setEndDate(null);
  };

  const handleFreezeToday = () =>
    runExclusive(async () => {
      await repository.createGoalFreezePeriod({
        goalId,
        startDate: getToday(),
      });
    });

  const handleFreezeWithDates = () =>
    runExclusive(async () => {
      await repository.createGoalFreezePeriod({ goalId, startDate, endDate });
      closeForm();
    });

  const handleResume = async () => {
    if (!activePeriod) return;
    await runExclusive(async () => {
      const now = getToday();
      if (activePeriod.startDate === now) {
        // 前日で終えると開始日より前に終わる期間になるため、削除する
        await repository.softDeleteGoalFreezePeriod(activePeriod.id);
      } else {
        await repository.updateGoalFreezePeriod(activePeriod.id, {
          endDate: addDays(now, -1),
        });
      }
    });
  };

  const handleDelete = (id: string) =>
    runExclusive(async () => {
      await repository.softDeleteGoalFreezePeriod(id);
      setDeletingId(null);
    });

  return {
    today,
    busy,
    sorted,
    activePeriod,
    deletingId,
    setDeletingId,
    showForm,
    setShowForm,
    startDate,
    setStartDate,
    endDate,
    setEndDate,
    handleFreezeToday,
    handleFreezeWithDates,
    handleResume,
    handleDelete,
    handleCancelForm: closeForm,
  };
}
