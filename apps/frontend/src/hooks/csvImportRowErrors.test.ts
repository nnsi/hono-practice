import {
  autoDetectMapping,
  parseCSVText,
} from "@packages/domain/csv/csvParser";
import { i18next, initI18n } from "@packages/i18n";
import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import { buildValidatedLogs } from "./csvImportUtils";

const JAPANESE = /[ぁ-んァ-ヶ一-龠]/;

// 日本語の列名の CSV。1 行目は正常、2 行目以降は行ごとに 1 つずつエラーを持つ
const csvText = [
  "日付,アクティビティ,数量",
  "2025-06-01,ランニング,5",
  ",ランニング,5",
  "abc,ランニング,5",
  "2099-01-01,ランニング,5",
  "2025-06-01,ランニング,",
  "2025-06-01,ランニング,abc",
  "2025-06-01,ランニング,-1",
  "2025-06-01,ランニング,1000000",
].join("\n");

function validate() {
  const { headers, data } = parseCSVText(csvText);
  return buildValidatedLogs(data, autoDetectMapping(headers), [], []);
}

describe("CSV 取り込みプレビューの行エラー", () => {
  beforeAll(async () => {
    await initI18n({ lng: "ja" });
  });
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2025-06-15T03:00:00Z"));
  });
  afterEach(async () => {
    vi.useRealTimers();
    await i18next.changeLanguage("ja");
  });

  it("日本語表示では、翻訳に移す前と同じ文言を出す", () => {
    const logs = validate();

    expect(logs[0].errors).toEqual([]);
    expect(logs.slice(1).map((log) => log.errors)).toEqual([
      [{ field: "date", message: "日付は必須です" }],
      [{ field: "date", message: "日付の形式が不正です" }],
      [{ field: "date", message: "未来の日付は指定できません" }],
      [{ field: "quantity", message: "数量は必須です" }],
      [{ field: "quantity", message: "数量は数値で入力してください" }],
      [{ field: "quantity", message: "数量は0以上で入力してください" }],
      [{ field: "quantity", message: "数量が大きすぎます" }],
    ]);
  });

  it("英語表示では、行エラーに日本語が残らない", async () => {
    await i18next.changeLanguage("en");
    const logs = validate();

    expect(logs[0].errors).toEqual([]);
    const messages = logs.slice(1).flatMap((log) => log.errors);
    expect(messages).toHaveLength(7);
    for (const { message } of messages) {
      expect(message).toMatch(/\S/);
      expect(message).not.toMatch(/rowError/);
      expect(message).not.toMatch(JAPANESE);
    }
  });
});
