import { useMemo } from "react";

import { useTranslation } from "@packages/i18n";

/** emoji-mart の Picker に渡す、表示言語に合わせた辞書と locale */
export function useEmojiPickerI18n() {
  const { t, i18n: i18next } = useTranslation("actiko");
  // 端末の言語が en-US なら en、訳の無い言語ならフォールバック先になる
  const locale = i18next.resolvedLanguage ?? i18next.language;

  const i18n = useMemo(
    () => ({
      search: t("emojiPicker.search"),
      search_no_results_1: t("emojiPicker.searchNoResultsTitle"),
      search_no_results_2: t("emojiPicker.searchNoResultsMessage"),
      pick: t("emojiPicker.pick"),
      add_custom: t("emojiPicker.addCustom"),
      categories: {
        activity: t("emojiPicker.activities"),
        custom: t("emojiPicker.categoryCustom"),
        flags: t("emojiPicker.flags"),
        foods: t("emojiPicker.categoryFoods"),
        frequent: t("emojiPicker.recentlyUsed"),
        nature: t("emojiPicker.categoryNature"),
        objects: t("emojiPicker.objects"),
        people: t("emojiPicker.categoryPeople"),
        places: t("emojiPicker.categoryPlaces"),
        search: t("emojiPicker.searchResults"),
        symbols: t("emojiPicker.symbols"),
      },
      skins: {
        choose: t("emojiPicker.skinChoose"),
        "1": t("emojiPicker.skinDefault"),
        "2": t("emojiPicker.skinLight"),
        "3": t("emojiPicker.skinMediumLight"),
        "4": t("emojiPicker.skinMedium"),
        "5": t("emojiPicker.skinMediumDark"),
        "6": t("emojiPicker.skinDark"),
      },
    }),
    [t],
  );

  return { i18n, locale };
}
