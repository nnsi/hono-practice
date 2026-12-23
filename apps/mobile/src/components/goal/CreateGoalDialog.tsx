import { useState } from "react";

import { useCreateGoalDialog } from "@packages/frontend-shared/hooks/useCreateGoalDialog";
import { useTranslation } from "@packages/i18n";
import { View } from "react-native";

import { mobileTestIds } from "../../testing/testIds";
import { FormButton } from "../common/FormButton";
import { ModalOverlay } from "../common/ModalOverlay";
import { CreateGoalForm } from "./CreateGoalForm";
import type { Activity, CreateGoalPayload } from "./types";

type CreateGoalDialogProps = {
  visible: boolean;
  activities: Activity[];
  onClose: () => void;
  onCreate: (payload: CreateGoalPayload) => Promise<void>;
};

export function CreateGoalDialog({
  visible,
  activities,
  onClose,
  onCreate,
}: CreateGoalDialogProps) {
  const { t } = useTranslation("goal");
  const [debtCapEnabled, setDebtCapEnabled] = useState(false);
  const [debtCapValue, setDebtCapValue] = useState("");

  const onCreateWithDebtCap = async (payload: CreateGoalPayload) => {
    const debtCap = debtCapEnabled ? Number(debtCapValue) : null;
    await onCreate({ ...payload, debtCap });
  };

  const {
    activityId,
    setActivityId,
    target,
    setTarget,
    startDate,
    setStartDate,
    endDate,
    setEndDate,
    dayTargetsEnabled,
    setDayTargetsEnabled,
    dayTargetValues,
    setDayTargetValues,
    submitting,
    errorMsg,
    selectedActivity,
    resetForm: resetFormBase,
    handleSubmit,
  } = useCreateGoalDialog(activities, onCreateWithDebtCap, t);

  const resetForm = () => {
    resetFormBase();
    setDebtCapEnabled(false);
    setDebtCapValue("");
  };

  const handleClose = () => {
    resetForm();
    onClose();
  };

  return (
    <ModalOverlay
      visible={visible}
      onClose={handleClose}
      title={t("createTitle")}
      testID={mobileTestIds.goalsCreate.dialog}
      footer={
        <View className="flex-row gap-2">
          <FormButton
            variant="secondary"
            label={t("cancelButton")}
            onPress={handleClose}
            className="flex-1"
          />
          <FormButton
            variant="primary"
            label={t("createButton")}
            onPress={handleSubmit}
            disabled={submitting}
            className="flex-1"
            testID={mobileTestIds.goalsCreate.submit}
          />
        </View>
      }
    >
      <CreateGoalForm
        activities={activities}
        activityId={activityId}
        setActivityId={setActivityId}
        target={target}
        setTarget={setTarget}
        startDate={startDate}
        setStartDate={setStartDate}
        endDate={endDate}
        setEndDate={setEndDate}
        dayTargetsEnabled={dayTargetsEnabled}
        setDayTargetsEnabled={setDayTargetsEnabled}
        dayTargetValues={dayTargetValues}
        setDayTargetValues={setDayTargetValues}
        debtCapEnabled={debtCapEnabled}
        setDebtCapEnabled={setDebtCapEnabled}
        debtCapValue={debtCapValue}
        setDebtCapValue={setDebtCapValue}
        selectedActivity={selectedActivity}
        errorMsg={errorMsg}
      />
    </ModalOverlay>
  );
}
