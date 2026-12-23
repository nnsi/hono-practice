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

vi.mock("expo-document-picker", () => ({ getDocumentAsync: vi.fn() }));
vi.mock("expo-file-system/legacy", () => ({
  EncodingType: { UTF8: "utf8" },
  readAsStringAsync: vi.fn(),
}));

import { validateRow } from "./useCSVParse";

const row = (date: string, quantity: string) => ({
  date,
  time: "",
  quantity,
  memo: "",
});

describe("validateRow", () => {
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

  it("正常な行はエラーを返さない", () => {
    expect(validateRow(row("2025-06-01", "5"))).toEqual([]);
    expect(validateRow(row("2025-06-01T09:00:00", "5"))).toEqual([]);
  });

  it("日本語表示では、翻訳に移す前と同じ文言を出す", () => {
    expect(validateRow(row("abc", "5"))).toEqual(["日付の形式が不正です"]);
    expect(validateRow(row("2099-01-01", "abc"))).toEqual([
      "未来の日付は指定できません",
      "数量は数値で入力してください",
    ]);
    expect(validateRow(row("2025-06-01", "-1"))).toEqual([
      "数量は0以上で入力してください",
    ]);
    expect(validateRow(row("2025-06-01", "1000000"))).toEqual([
      "数量が大きすぎます",
    ]);
  });

  it("英語表示では、エラーに日本語が残らない", async () => {
    await i18next.changeLanguage("en");
    expect(validateRow(row("2099-01-01", "abc"))).toEqual([
      "Future dates are not allowed",
      "Quantity must be a number",
    ]);
  });
});
