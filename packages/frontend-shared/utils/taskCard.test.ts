import { describe, expect, it } from "vitest";

import { resolveTaskLinks, shouldShowMoveToToday } from "./taskCard";

describe("resolveTaskLinks", () => {
  const walk = { name: "散歩" };
  const outside = { activityId: "walk", name: "屋外", deletedAt: null };
  const activityMap = new Map([["walk", walk]]);
  const kindMap = new Map<
    string,
    { activityId: string; name: string; deletedAt: string | null }
  >([
    ["outside", outside],
    ["deleted", { ...outside, deletedAt: "2026-09-30T00:00:00Z" }],
    ["other", { ...outside, activityId: "run" }],
  ]);
  const resolve = (activityId: string | null, activityKindId: string | null) =>
    resolveTaskLinks({ activityId, activityKindId }, activityMap, kindMap);

  it("紐づくアクティビティと種類を返す", () => {
    expect(resolve("walk", "outside")).toEqual({
      linkedActivity: walk,
      linkedKind: outside,
    });
  });

  it.each([
    ["削除済みの種類", "deleted"],
    ["別のアクティビティの種類", "other"],
    ["見つからない種類", "missing"],
    ["種類の指定なし", null],
  ])("%s は紐づけない", (_, kindId) => {
    expect(resolve("walk", kindId)).toEqual({
      linkedActivity: walk,
      linkedKind: null,
    });
  });

  it("アクティビティの指定が無い、または見つからないときは null を返す", () => {
    expect(resolve(null, "outside")).toEqual({
      linkedActivity: null,
      linkedKind: null,
    });
    expect(resolve("missing", null).linkedActivity).toBeNull();
  });
});

describe("shouldShowMoveToToday", () => {
  const base = {
    task: { doneDate: null, startDate: "2026-09-29" },
    archived: false,
    canMove: true,
    today: "2026-09-30",
  };

  it.each([
    "2026-09-29",
    "2026-10-01",
    null,
  ])("開始日が今日でない未完了のタスクに出す (開始日: %s)", (startDate) => {
    expect(
      shouldShowMoveToToday({ ...base, task: { doneDate: null, startDate } }),
    ).toBe(true);
  });

  it.each([
    ["開始日が今日", { task: { doneDate: null, startDate: "2026-09-30" } }],
    ["完了済み", { task: { doneDate: "2026-09-29", startDate: "2026-09-29" } }],
    ["アーカイブ済み", { archived: true }],
    ["移動の操作を受け付けない", { canMove: false }],
  ])("%s なら出さない", (_, override) => {
    expect(shouldShowMoveToToday({ ...base, ...override })).toBe(false);
  });
});
