import { useNumpadMode } from "@packages/frontend-shared/recording-modes/modes/useNumpadMode";
import type { RecordingModeProps } from "@packages/frontend-shared/recording-modes/types";
import { useTranslation } from "@packages/i18n";
import { ClipboardPaste } from "lucide-react-native";
import { Text, TouchableOpacity, View } from "react-native";

import { mobileTestIdsExt } from "../../../testing/testIdsExt";
import { FormButton } from "../../common/FormButton";
import { KindSelector } from "../parts/KindSelector";
import { MemoInput } from "../parts/MemoInput";

const NUMPAD_ROWS = [
  ["7", "8", "9"],
  ["4", "5", "6"],
  ["1", "2", "3"],
  ["C", "0", "backspace"],
] as const;

function keyLabel(key: string): string {
  if (key === "backspace") return "\u232b";
  return key;
}

function keyStyle(key: string): string {
  if (key === "C") return "bg-red-100";
  if (key === "backspace") return "bg-gray-200 dark:bg-gray-700";
  return "bg-gray-100 dark:bg-gray-800";
}

function keyTextStyle(key: string): string {
  if (key === "C") return "text-red-600 dark:text-red-400 text-xl font-medium";
  return "text-xl font-medium text-gray-800 dark:text-gray-200";
}

async function readClipboard(): Promise<string | null> {
  try {
    if (typeof navigator !== "undefined" && navigator.clipboard?.readText) {
      return await navigator.clipboard.readText();
    }
    return null;
  } catch {
    return null;
  }
}

export function NumpadMode(props: RecordingModeProps) {
  const { t } = useTranslation("recording");
  const vm = useNumpadMode(props);

  const handlePaste = async () => {
    const text = await readClipboard();
    if (text) vm.pasteFromClipboard(text);
  };

  return (
    <View className="gap-4">
      {vm.kinds.length > 0 && (
        <KindSelector
          kinds={vm.kinds}
          selectedKindId={vm.selectedKindId}
          onSelect={vm.setSelectedKindId}
        />
      )}

      <View
        className="flex-row items-center px-2 py-3"
        style={{ minHeight: 64 }}
      >
        <TouchableOpacity
          onPress={handlePaste}
          className="p-2"
          accessibilityRole="button"
          accessibilityLabel="Paste from clipboard"
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        >
          <ClipboardPaste size={20} color="#9ca3af" />
        </TouchableOpacity>
        <View className="flex-1 items-end">
          <Text className="text-4xl font-bold text-gray-900 dark:text-gray-100">
            {vm.formattedDisplay}
            {vm.quantityUnit ? (
              <Text className="text-lg text-gray-500 dark:text-gray-400">
                {" "}
                {vm.quantityUnit}
              </Text>
            ) : null}
          </Text>
        </View>
      </View>

      <View className="gap-2">
        {NUMPAD_ROWS.map((row) => (
          <View key={row.join("")} className="flex-row gap-2">
            {row.map((key) => (
              <TouchableOpacity
                key={key}
                className={`flex-1 py-4 rounded-lg items-center ${keyStyle(key)}`}
                onPress={() => vm.pressKey(key)}
                accessibilityRole="button"
                accessibilityLabel={keyLabel(key)}
                testID={mobileTestIdsExt.recordingNumpad.key(key)}
              >
                <Text className={keyTextStyle(key)}>{keyLabel(key)}</Text>
              </TouchableOpacity>
            ))}
          </View>
        ))}
      </View>

      <MemoInput value={vm.memo} onChangeText={vm.setMemo} />
      <FormButton
        variant="primary"
        label={vm.isSubmitting ? t("saving") : t("save")}
        onPress={vm.submit}
        disabled={vm.isSubmitting}
        testID={mobileTestIdsExt.recordingNumpad.saveButton}
      />
    </View>
  );
}
