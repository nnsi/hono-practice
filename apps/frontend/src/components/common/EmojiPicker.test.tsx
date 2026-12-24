import { i18next, initI18n } from "@packages/i18n";
import { fireEvent, render, screen } from "@testing-library/react";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { EmojiPicker } from "./EmojiPicker";

const pickerProps = vi.fn();
vi.mock("@emoji-mart/data", () => ({ default: {} }));
vi.mock("@emoji-mart/react", () => ({
  default: (props: Record<string, unknown>) => {
    pickerProps(props);
    return null;
  },
}));

// @emoji-mart/data 1.2.1 の i18n/ja.json と同じ文言 (翻訳に移す前の表示)
const jaDictionary = {
  search: "検索",
  search_no_results_1: "残念！",
  search_no_results_2: "その絵文字は見つかりませんでした",
  pick: "絵文字を選択...",
  add_custom: "絵文字を追加する",
  categories: {
    activity: "アクティビティ",
    custom: "カスタム",
    flags: "旗",
    foods: "フード＆ドリンク",
    frequent: "よく使う絵文字",
    nature: "動物＆自然",
    objects: "オブジェクト",
    people: "スマイリー＆人",
    places: "トラベル＆場所",
    search: "検索結果",
    symbols: "記号",
  },
  skins: {
    choose: "デフォルトの肌の色を選択する",
    "1": "標準",
    "2": "明るい肌色",
    "3": "やや明るい肌色",
    "4": "肌色",
    "5": "やや濃い肌色",
    "6": "濃い肌色",
  },
};

const enDictionary = {
  search: "Search",
  search_no_results_1: "Oh no!",
  search_no_results_2: "That emoji couldn’t be found",
  pick: "Pick an emoji…",
  add_custom: "Add custom emoji",
  categories: {
    activity: "Activities",
    custom: "Custom",
    flags: "Flags",
    foods: "Food & Drink",
    frequent: "Recently used",
    nature: "Animals & Nature",
    objects: "Objects",
    people: "Smileys & People",
    places: "Travel & Places",
    search: "Search Results",
    symbols: "Symbols",
  },
  skins: {
    choose: "Choose default skin tone",
    "1": "Default",
    "2": "Light",
    "3": "Medium-Light",
    "4": "Medium",
    "5": "Medium-Dark",
    "6": "Dark",
  },
};

describe("EmojiPicker に渡す辞書", () => {
  beforeAll(async () => {
    await initI18n({ lng: "ja" });
  });
  beforeEach(() => {
    pickerProps.mockClear();
  });

  it.each([
    { lng: "ja", locale: "ja", i18n: jaDictionary },
    { lng: "en", locale: "en", i18n: enDictionary },
    { lng: "en-US", locale: "en", i18n: enDictionary },
  ])("表示言語 $lng の辞書と locale を渡す", async ({ lng, locale, i18n }) => {
    await i18next.changeLanguage(lng);
    render(
      <EmojiPicker value="" onChange={vi.fn()}>
        <button type="button">open</button>
      </EmojiPicker>,
    );
    fireEvent.click(screen.getByRole("button", { name: "open" }));

    expect(pickerProps).toHaveBeenLastCalledWith(
      expect.objectContaining({ i18n, locale }),
    );
  });
});
