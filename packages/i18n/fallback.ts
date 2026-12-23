import i18next from "i18next";

import { resources } from "./instance";

type CommonKey = keyof (typeof resources)["ja"]["common"];

/**
 * i18next の初期化に失敗していても文言を返す。
 * 翻訳を引けないときは同梱の日本語リソースを直接使うため、ErrorBoundary など
 * 「他が壊れていても表示する」画面で使う。
 */
export function translateCommonSafely(key: CommonKey): string {
  try {
    if (i18next.isInitialized) {
      const text = i18next.t(key, { ns: "common" });
      if (text && text !== key) return text;
    }
  } catch {
    // 下のフォールバックを使う
  }
  return resources.ja.common[key];
}
