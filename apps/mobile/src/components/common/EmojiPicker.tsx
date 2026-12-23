import { useState } from "react";

import { useTranslation } from "@packages/i18n";
import { Text, TouchableOpacity, View } from "react-native";
import RNEmojiPicker, { type EmojiType } from "rn-emoji-keyboard";

import { useThemeContext } from "../../contexts/ThemeContext";

type EmojiPickerProps = {
  value: string;
  onChange: (emoji: string) => void;
};

export function EmojiPicker({ value, onChange }: EmojiPickerProps) {
  const { colors } = useThemeContext();
  const { t } = useTranslation("actiko");
  const [isOpen, setIsOpen] = useState(false);

  const handleSelect = (emojiObject: EmojiType) => {
    onChange(emojiObject.emoji);
  };

  return (
    <View>
      <Text className="text-sm text-gray-500 dark:text-gray-400 mb-1">
        {t("emoji")}
      </Text>
      <TouchableOpacity
        className="border border-gray-300 dark:border-gray-600 rounded-lg px-4 py-3 items-center bg-white dark:bg-gray-800"
        onPress={() => setIsOpen(true)}
      >
        <Text className="text-3xl">{value || "📝"}</Text>
      </TouchableOpacity>
      <RNEmojiPicker
        open={isOpen}
        onClose={() => setIsOpen(false)}
        onEmojiSelected={handleSelect}
        translation={{
          recently_used: t("emojiPicker.recentlyUsed"),
          smileys_emotion: t("emojiPicker.smileysEmotion"),
          people_body: t("emojiPicker.peopleBody"),
          animals_nature: t("emojiPicker.animalsNature"),
          food_drink: t("emojiPicker.foodDrink"),
          travel_places: t("emojiPicker.travelPlaces"),
          activities: t("emojiPicker.activities"),
          objects: t("emojiPicker.objects"),
          symbols: t("emojiPicker.symbols"),
          flags: t("emojiPicker.flags"),
          search: t("emojiPicker.search"),
        }}
        enableSearchBar
      />
    </View>
  );
}
