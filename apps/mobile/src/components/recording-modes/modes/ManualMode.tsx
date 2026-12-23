import { useRef } from "react";

import { useManualMode } from "@packages/frontend-shared/recording-modes/modes/useManualMode";
import type { RecordingModeProps } from "@packages/frontend-shared/recording-modes/types";
import { useTranslation } from "@packages/i18n";
import { Text, View } from "react-native";

import { mobileTestIds } from "../../../testing/testIds";
import { FormButton } from "../../common/FormButton";
import { FormInput } from "../../common/FormInput";
import type { IMESafeTextInputRef } from "../../common/imeTextInputTypes";
import { KindSelector } from "../parts/KindSelector";
import { MemoInput } from "../parts/MemoInput";

export function ManualMode(props: RecordingModeProps) {
  const { t } = useTranslation("recording");
  const vm = useManualMode(props);
  const quantityRef = useRef<IMESafeTextInputRef>(null);

  return (
    <View className="gap-4">
      {vm.kinds.length > 0 && (
        <KindSelector
          kinds={vm.kinds}
          selectedKindId={vm.selectedKindId}
          onSelect={vm.setSelectedKindId}
        />
      )}

      <View>
        <Text className="text-sm font-medium text-gray-600 dark:text-gray-400 mb-1">
          {t("quantity")}
          {vm.quantityUnit ? ` (${vm.quantityUnit})` : ""}
        </Text>
        <FormInput
          ref={quantityRef}
          value={vm.quantity}
          onChangeText={vm.setQuantity}
          keyboardType="decimal-pad"
          autoFocus
          onFocus={() => {
            setTimeout(() => {
              const node = quantityRef.current;
              if (node?.select) {
                node.select();
              } else {
                node?.setSelection(0, vm.quantity.length);
              }
            }, 0);
          }}
          accessibilityLabel={t("quantity")}
          testID={mobileTestIds.recordDialog.quantityInput}
        />
      </View>

      <MemoInput value={vm.memo} onChangeText={vm.setMemo} />
      <FormButton
        variant="primary"
        label={vm.isSubmitting ? t("saving") : t("save")}
        onPress={vm.submit}
        disabled={vm.isSubmitting}
        testID={mobileTestIds.recordDialog.saveButton}
      />
    </View>
  );
}
