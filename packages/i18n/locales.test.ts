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
