import { autoDetectMapping } from "@packages/domain/csv/csvParser";
import { i18next, initI18n } from "@packages/i18n";
import { beforeAll, describe, expect, it } from "vitest";

import type { DexieActivity, DexieActivityKind } from "../db/schema";
import {
  CSV_TEMPLATE_CONTENT,
  buildValidatedLogs,
  parseCSVFile,
} from "./csvImportUtils";

// 翻訳へ置き換える前のアプリが書き出したファイルの内容。
// 利用者の手元に残っているため、buildCSVContent で作り直さず固定値で持つ。
const EXPORTED_CSV =
  '\uFEFFdate,activity,kind,quantity,memo\n2026-01-15,ランニング,朝ラン,3,"朝の,メモ"\n2026-01-16,読書,,60,';
const JAPANESE_HEADER_CSV =
  "日付,アクティビティ,種別,数量,メモ\n2026-01-15,ランニング,朝ラン,3,晴れ";

const activities = [
  { id: "act-run", name: "ランニング" },
  { id: "act-read", name: "読書" },
] as DexieActivity[];
const kinds = [
  { id: "kind-1", activityId: "act-run", name: "朝ラン" },
] as DexieActivityKind[];

async function importCSV(content: string) {
  const { headers, data } = await parseCSVFile(
    new File([content], "logs.csv", { type: "text/csv" }),
  );
  return buildValidatedLogs(
    data,
    autoDetectMapping(headers),
    activities,
    kinds,
  );
}

describe.each(["ja", "en"])("CSV 読み込みの互換性 (表示言語 %s)", (lng) => {
  beforeAll(async () => {
    await initI18n({ lng });
    await i18next.changeLanguage(lng);
  });

  it("変更前に書き出した CSV を読み込める", async () => {
    expect(await importCSV(EXPORTED_CSV)).toEqual([
      {
        date: "2026-01-15",
        activityName: "ランニング",
        activityId: "act-run",
        kindName: "朝ラン",
        quantity: 3,
        memo: "朝の,メモ",
        isNewActivity: false,
        errors: [],
      },
      {
        date: "2026-01-16",
        activityName: "読書",
        activityId: "act-read",
        kindName: "",
        quantity: 60,
        memo: "",
        isNewActivity: false,
        errors: [],
      },
    ]);
  });

  it("日本語の列名の CSV を読み込める", async () => {
    expect(await importCSV(JAPANESE_HEADER_CSV)).toMatchObject([
      {
        date: "2026-01-15",
        activityId: "act-run",
        kindName: "朝ラン",
        quantity: 3,
        memo: "晴れ",
        errors: [],
      },
    ]);
  });

  it("配布済みテンプレートの列を認識できる", async () => {
    const logs = await importCSV(CSV_TEMPLATE_CONTENT);
    expect(logs.map((log) => [log.date, log.quantity, log.memo])).toEqual([
      ["2024-01-01", 5, "朝ラン"],
      ["2024-01-02", 60, "TypeScript本"],
    ]);
  });
});
