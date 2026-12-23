import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { buildCSVContent } from "./csvExport";
import {
  autoDetectMapping,
  parseCSVText,
  validateDate,
  validateQuantity,
} from "./csvParser";

// 画面の文言を翻訳に移しても、CSV の列名の照合 (データ) は変えていないことを確かめる。
describe("CSV の読み込み", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2025-06-15T03:00:00Z"));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("日本語の列名の CSV を読み込める", () => {
    const text = [
      "日付,アクティビティ,種別,数量,メモ",
      "2025-06-01,ランニング,ジョギング,5,朝ラン",
      "2025-06-02,読書,,60,",
    ].join("\n");

    const { headers, data } = parseCSVText(text);
    const mapping = autoDetectMapping(headers);

    expect(mapping).toEqual({
      date: "日付",
      activity: "アクティビティ",
      kind: "種別",
      quantity: "数量",
      memo: "メモ",
    });
    expect(data).toHaveLength(2);
    for (const row of data) {
      expect(validateDate(row[mapping.date as string])).toBeNull();
      expect(
        validateQuantity(row[mapping.quantity as string]).error,
      ).toBeNull();
    }
    expect(data[0][mapping.activity as string]).toBe("ランニング");
    expect(data[0][mapping.kind as string]).toBe("ジョギング");
    expect(validateQuantity(data[1][mapping.quantity as string]).value).toBe(
      60,
    );
    expect(data[0][mapping.memo as string]).toBe("朝ラン");
  });

  it("別名の日本語の列名 (活動・タイプ・時間・回数・備考) も読み込める", () => {
    expect(
      autoDetectMapping(["日付", "活動", "タイプ", "時間", "備考"]),
    ).toEqual({
      date: "日付",
      activity: "活動",
      kind: "タイプ",
      quantity: "時間",
      memo: "備考",
    });
    expect(autoDetectMapping(["日付", "回数"])).toEqual({
      date: "日付",
      quantity: "回数",
    });
  });

  it("書き出した CSV をそのまま読み込める", () => {
    const exported = buildCSVContent(
      [
        {
          activityId: "a1",
          activityKindId: "k1",
          date: "2025-06-01",
          quantity: 5,
          memo: "朝ラン, 公園",
        },
        {
          activityId: "a2",
          activityKindId: null,
          date: "2025-06-02",
          quantity: 1.5,
          memo: "",
        },
      ],
      new Map([
        ["a1", { name: "ランニング" }],
        ["a2", { name: "読書" }],
      ]),
      new Map([["k1", { name: "ジョギング" }]]),
    );

    // 取り込みは FileReader / UTF-8 の読み込みで BOM が外れた文字列を受け取る
    const { headers, data } = parseCSVText(exported.replace(/^\uFEFF/, ""));
    const mapping = autoDetectMapping(headers);

    expect(mapping).toEqual({
      date: "date",
      activity: "activity",
      kind: "kind",
      quantity: "quantity",
      memo: "memo",
    });
    expect(data).toEqual([
      {
        date: "2025-06-01",
        activity: "ランニング",
        kind: "ジョギング",
        quantity: "5",
        memo: "朝ラン, 公園",
      },
      {
        date: "2025-06-02",
        activity: "読書",
        kind: "",
        quantity: "1.5",
        memo: "",
      },
    ]);
    for (const row of data) {
      expect(validateDate(row.date)).toBeNull();
      expect(validateQuantity(row.quantity).error).toBeNull();
    }
  });

  it("行のエラーは文言ではなくコードで返す", () => {
    expect(validateDate("")).toBe("dateRequired");
    expect(validateDate("abc")).toBe("dateInvalid");
    expect(validateDate("2099-01-01")).toBe("dateInFuture");
    expect(validateQuantity("").error).toBe("quantityRequired");
    expect(validateQuantity("abc").error).toBe("quantityNotNumber");
    expect(validateQuantity("-1").error).toBe("quantityNegative");
    expect(validateQuantity("1000000").error).toBe("quantityTooLarge");
  });
});
