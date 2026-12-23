import { describe, expect, it } from "vitest";

import { resources } from "./instance";

const placeholders = (text: string) =>
  [...text.matchAll(/\{\{\s*(\w+)/g)].map((m) => m[1]).sort();

const namespaces = [
  "common",
  "settings",
  "csv",
  "actiko",
  "recording",
  "subscription",
] as const;

describe.each(namespaces)("locales/%s", (ns) => {
  const ja: Record<string, string> = resources.ja[ns];
  const en: Record<string, string> = resources.en[ns];

  it("ja と en のキーが一致する", () => {
    expect(Object.keys(en).sort()).toEqual(Object.keys(ja).sort());
  });

  it("en に空文字や日本語が無く、差し込み変数が ja と一致する", () => {
    for (const [key, text] of Object.entries(en)) {
      expect(text, key).toMatch(/\S/);
      expect(text, key).not.toMatch(/[ぁ-んァ-ヶ一-龠]/);
      expect(placeholders(text), key).toEqual(placeholders(ja[key]));
    }
  });
});

// packages/domain・frontend-shared の直書きから移した文言。ja は移す前の文言と同じであること。
describe("共有パッケージから移した文言", () => {
  const moved: {
    ns: "csv" | "goal" | "stats" | "feedback";
    key: string;
    ja: string;
  }[] = [
    { ns: "csv", key: "rowError.dateRequired", ja: "日付は必須です" },
    { ns: "csv", key: "rowError.dateInvalid", ja: "日付の形式が不正です" },
    {
      ns: "csv",
      key: "rowError.dateInFuture",
      ja: "未来の日付は指定できません",
    },
    { ns: "csv", key: "rowError.quantityRequired", ja: "数量は必須です" },
    {
      ns: "csv",
      key: "rowError.quantityNotNumber",
      ja: "数量は数値で入力してください",
    },
    {
      ns: "csv",
      key: "rowError.quantityNegative",
      ja: "数量は0以上で入力してください",
    },
    { ns: "csv", key: "rowError.quantityTooLarge", ja: "数量が大きすぎます" },
    {
      ns: "goal",
      key: "errorActivityRequired",
      ja: "アクティビティを選択してください",
    },
    {
      ns: "goal",
      key: "errorInvalidTarget",
      ja: "日次目標は0より大きい数値を入力してください",
    },
    {
      ns: "goal",
      key: "errorStartDateRequired",
      ja: "開始日を入力してください",
    },
    {
      ns: "goal",
      key: "errorInvalidEndDate",
      ja: "終了日は開始日より後の日付にしてください",
    },
    {
      ns: "goal",
      key: "errorInvalidDebtCap",
      ja: "負債上限は0より大きい数値を入力してください",
    },
    { ns: "goal", key: "errorCreateFailed", ja: "作成に失敗しました" },
    { ns: "stats", key: "defaultKind", ja: "未指定" },
    { ns: "stats", key: "goalLineLabel", ja: "目標: {{value}}{{unit}}" },
    {
      ns: "stats",
      key: "goalLineLabelNumbered",
      ja: "目標{{index}}: {{value}}{{unit}}",
    },
    { ns: "stats", key: "durationHours", ja: "{{hours}}時間" },
    { ns: "stats", key: "durationMinutes", ja: "{{minutes}}分" },
    {
      ns: "stats",
      key: "durationHoursMinutes",
      ja: "{{hours}}時間{{minutes}}分",
    },
    { ns: "feedback", key: "goalLabelFallback", ja: "目標{{target}}/日" },
  ];

  it.each(moved)("$ns:$key が ja と en の両方にある", ({ ns, key, ja }) => {
    const jaTexts: Record<string, string> = resources.ja[ns];
    const enTexts: Record<string, string> = resources.en[ns];

    expect(jaTexts[key]).toBe(ja);
    expect(enTexts[key]).toMatch(/\S/);
    expect(enTexts[key]).not.toMatch(/[ぁ-んァ-ヶ一-龠]/);
    expect(placeholders(enTexts[key])).toEqual(placeholders(ja));
  });
});
