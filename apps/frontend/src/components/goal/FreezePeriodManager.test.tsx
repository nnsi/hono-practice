import { getToday } from "@packages/frontend-shared/utils/dateUtils";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { FreezePeriodManager } from "./FreezePeriodManager";

const mocks = vi.hoisted(() => ({
  periods: [] as { id: string; startDate: string; endDate: string | null }[],
  create: vi.fn(),
  update: vi.fn(),
  remove: vi.fn(),
  sync: vi.fn(),
}));

vi.mock("@packages/i18n", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
vi.mock("dexie-react-hooks", () => ({ useLiveQuery: () => mocks.periods }));
vi.mock("../../db/schema", () => ({ db: {} }));
vi.mock("../../db/goalFreezePeriodRepository", () => ({
  goalFreezePeriodRepository: {
    createGoalFreezePeriod: mocks.create,
    updateGoalFreezePeriod: mocks.update,
    softDeleteGoalFreezePeriod: mocks.remove,
  },
}));
vi.mock("../../sync/syncEngine", () => ({
  syncEngine: { syncGoalFreezePeriods: mocks.sync },
}));

const button = (name: string) =>
  screen.getByRole<HTMLButtonElement>("button", { name });

async function expectDisabledWhileSaving(
  name: string,
  operation: typeof mocks.create,
) {
  let finish: () => void = () => {};
  operation.mockReturnValue(
    new Promise<void>((resolve) => {
      finish = resolve;
    }),
  );
  expect(button(name).disabled).toBe(false);

  fireEvent.click(button(name));
  expect(button(name).disabled).toBe(true);
  fireEvent.click(button(name));
  expect(operation).toHaveBeenCalledTimes(1);

  await act(async () => finish());
}

describe("FreezePeriodManager", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.periods = [];
  });

  it("今日から停止するボタンは処理中に無効になる", async () => {
    render(<FreezePeriodManager goalId="goal-1" />);
    await expectDisabledWhileSaving("freezeTodayButton", mocks.create);
    expect(button("freezeTodayButton").disabled).toBe(false);
  });

  it("日付指定の停止ボタンは処理中に無効になり、終了日の未設定は null で保存する", async () => {
    render(<FreezePeriodManager goalId="goal-1" />);
    fireEvent.click(button("freezeByDateButton"));
    await expectDisabledWhileSaving("freezeConfirmButton", mocks.create);
    expect(mocks.create).toHaveBeenCalledWith({
      goalId: "goal-1",
      startDate: getToday(),
      endDate: null,
    });
  });

  it("再開ボタンは処理中に無効になる", async () => {
    mocks.periods = [{ id: "p1", startDate: "2020-01-01", endDate: null }];
    render(<FreezePeriodManager goalId="goal-1" />);
    await expectDisabledWhileSaving("resumeButton", mocks.update);
    expect(button("resumeButton").disabled).toBe(false);
  });
});
