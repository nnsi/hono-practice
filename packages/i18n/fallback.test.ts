import { afterEach, describe, expect, it, vi } from "vitest";

import { translateCommonSafely } from "./fallback";
import { i18next, initI18n } from "./instance";

// 先頭のケースは未初期化の i18next に依存するため、順序を変えない
describe("translateCommonSafely", () => {
  afterEach(() => vi.restoreAllMocks());

  it("初期化前は日本語リソースの文言を返す", () => {
    expect(i18next.isInitialized).toBeFalsy();
    expect(translateCommonSafely("errorBoundary.title")).toBe(
      "エラーが発生しました",
    );
  });

  it("初期化後は現在の言語の文言を返す", async () => {
    await initI18n({ lng: "en" });
    expect(translateCommonSafely("errorBoundary.title")).toBe(
      "Something went wrong",
    );
    await i18next.changeLanguage("ja");
    expect(translateCommonSafely("errorBoundary.title")).toBe(
      "エラーが発生しました",
    );
  });

  it("翻訳の取得が例外を投げても文言を返す", () => {
    vi.spyOn(i18next, "t").mockImplementation(() => {
      throw new Error("broken");
    });
    expect(translateCommonSafely("errorBoundary.retry")).toBe("リトライ");
  });
});
