import { i18next, initI18n } from "@packages/i18n";
import { beforeAll, describe, expect, it, vi } from "vitest";

const { readAsStringAsync } = vi.hoisted(() => ({
  readAsStringAsync: vi.fn(),
}));

vi.mock("expo-document-picker", () => ({
  getDocumentAsync: async () => ({
    canceled: false,
    assets: [{ name: "logs.csv", uri: "file://logs.csv" }],
  }),
}));
vi.mock("expo-file-system/legacy", () => ({
  EncodingType: { UTF8: "utf8" },
  readAsStringAsync,
}));

import { pickAndParseCSV } from "./useCSVParse";

// 翻訳へ置き換える前のアプリが書き出したファイルの内容。
// 利用者の手元に残っているため、buildCSVContent で作り直さず固定値で持つ。
const EXPORTED_CSV =
  '\uFEFFdate,activity,kind,quantity,memo\n2026-01-15,ランニング,朝ラン,3,"朝の,メモ"';
const JAPANESE_HEADER_CSV =
  "日付,時刻,アクティビティ,種別,数量,メモ\n2026-01-15,07:30,ランニング,朝ラン,3,晴れ";

async function parse(content: string) {
  readAsStringAsync.mockResolvedValue(content);
  const onParsed = vi.fn();
  const setError = vi.fn();
  await pickAndParseCSV(vi.fn(), setError, vi.fn(), onParsed);
  expect(setError.mock.calls).toEqual([[null]]);
  return onParsed.mock.calls[0][0];
}

describe.each(["ja", "en"])("CSV 読み込みの互換性 (表示言語 %s)", (lng) => {
  beforeAll(async () => {
    await initI18n({ lng });
    await i18next.changeLanguage(lng);
  });

  it("変更前に書き出した CSV を読み込める", async () => {
    expect(await parse(EXPORTED_CSV)).toEqual([
      { date: "2026-01-15", time: "", quantity: "3", memo: "朝の,メモ" },
    ]);
  });

  it("日本語の列名 (時刻を含む) の CSV を読み込める", async () => {
    expect(await parse(JAPANESE_HEADER_CSV)).toEqual([
      { date: "2026-01-15", time: "07:30", quantity: "3", memo: "晴れ" },
    ]);
  });
});
