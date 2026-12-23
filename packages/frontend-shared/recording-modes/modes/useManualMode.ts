import { useState } from "react";

import type { RecordingModeProps, UseRecordingModeHook } from "../types";

export type ManualModeViewModel = {
  quantity: string;
  setQuantity: (v: string) => void;
  memo: string;
  setMemo: (v: string) => void;
  selectedKindId: string | null;
  setSelectedKindId: (id: string | null) => void;
  submit: () => void;
  isSubmitting: boolean;
  kinds: RecordingModeProps["kinds"];
  quantityUnit: string;
};

export const useManualMode: UseRecordingModeHook<"manual"> = (
  props: RecordingModeProps,
): ManualModeViewModel => {
  const [quantity, setQuantity] = useState("1");
  const [memo, setMemo] = useState("");
  const [selectedKindId, setSelectedKindId] = useState<string | null>(null);

  const submit = () => {
    const parsed = quantity !== "" ? Number(quantity) : null;
    if (parsed !== null && !Number.isFinite(parsed)) return;
    if (parsed !== null && (parsed < 0 || parsed > 999999)) return;
    props.onSave({ quantity: parsed, memo, activityKindId: selectedKindId });
  };

  return {
    quantity,
    setQuantity,
    memo,
    setMemo,
    selectedKindId,
    setSelectedKindId,
    submit,
    isSubmitting: props.isSubmitting,
    kinds: props.kinds,
    quantityUnit: props.activity.quantityUnit,
  };
};
