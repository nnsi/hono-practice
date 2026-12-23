import { getToday } from "@packages/frontend-shared/utils/dateUtils";
import { useTranslation } from "@packages/i18n";
import { VALIDATION as V } from "@packages/types/validation";
import dayjs from "dayjs";
import { Text, View } from "react-native";

import { useLiveQuery } from "../../db/useLiveQuery";
import { useActivities } from "../../hooks/useActivities";
import { useIconBlobMap } from "../../hooks/useIconBlobMap";
import { activityRepository } from "../../repositories/activityRepository";
import { mobileTestIds } from "../../testing/testIds";
import { DatePickerField } from "../common/DatePickerField";
import { FormInput } from "../common/FormInput";
import { FormTextarea } from "../common/FormTextarea";
import { ModalOverlay } from "../common/ModalOverlay";
import { OptionalDatePickerField } from "../common/OptionalDatePickerField";
import { TaskActivityPicker } from "./TaskActivityPicker";
import { TaskEditDialogFooter } from "./TaskEditDialogFooter";
import type { TaskItem } from "./types";
import { useTaskEditDialog } from "./useTaskEditDialog";

export function TaskEditDialog({
  task,
  onClose,
  onSuccess,
  onDelete,
}: {
  task: TaskItem;
  onClose: () => void;
  onSuccess: () => void;
  onDelete: (id: string) => void;
}) {
  const { t } = useTranslation("task");
  const {
    title,
    setTitle,
    activityId,
    setActivityId,
    activityKindId,
    setActivityKindId,
    quantity,
    setQuantity,
    startDate,
    setStartDate,
    dueDate,
    setDueDate,
    memo,
    setMemo,
    isSubmitting,
    isArchived,
    handleSave,
  } = useTaskEditDialog(task, onSuccess);

  const { activities } = useActivities();
  const iconBlobMap = useIconBlobMap();

  const kinds = useLiveQuery(
    "activity_kinds",
    () =>
      activityId
        ? activityRepository.getActivityKindsByActivityId(activityId)
        : Promise.resolve([]),
    [activityId],
  );
  const selectedActivity = activityId
    ? activities.find((a) => a.id === activityId)
    : null;
  const inputClass = isArchived
    ? "bg-gray-100 dark:bg-gray-800 text-gray-500 dark:text-gray-400"
    : "text-gray-900 dark:text-gray-100 bg-white dark:bg-gray-800";
  const handleSetActivityId = (id: string | null) => {
    setActivityId(id);
    setActivityKindId(null);
    setQuantity(null);
  };

  return (
    <ModalOverlay
      visible
      onClose={onClose}
      title={t("edit.title")}
      testID={mobileTestIds.tasks.editDialog}
      footer={
        <TaskEditDialogFooter
          taskId={task.id}
          title={title}
          isSubmitting={isSubmitting}
          onDelete={onDelete}
          onClose={onClose}
          onSave={handleSave}
        />
      }
    >
      <View className="gap-4 pb-4">
        {isArchived && (
          <Text className="text-xs text-gray-500 dark:text-gray-400">
            {t("edit.warning")}
          </Text>
        )}

        <View>
          <Text className="text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
            {t("create.label.title")}
          </Text>
          <FormInput
            value={title}
            onChangeText={setTitle}
            maxLength={V.TASK_TITLE_MAX}
            placeholder={t("edit.placeholder.title")}
            editable={!isArchived}
            className={inputClass}
            accessibilityLabel={t("create.label.title")}
            testID={mobileTestIds.tasks.editTitleInput}
          />
        </View>

        <TaskActivityPicker
          activities={activities}
          iconBlobMap={iconBlobMap}
          activityId={activityId}
          onActivityIdChange={handleSetActivityId}
          kinds={kinds ?? []}
          activityKindId={activityKindId}
          onActivityKindIdChange={setActivityKindId}
          disabled={isArchived}
        />

        {activityId && (
          <View>
            <Text className="text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
              {t("create.label.quantityOptional")}
              {selectedActivity?.quantityUnit
                ? t("create.label.quantityUnit", {
                    unit: selectedActivity.quantityUnit,
                  })
                : ""}
            </Text>
            <FormInput
              value={quantity !== null ? String(quantity) : ""}
              onChangeText={(v) => {
                const parsed = parseFloat(v);
                setQuantity(
                  v === "" ? null : Number.isNaN(parsed) ? null : parsed,
                );
              }}
              placeholder={t("create.placeholder.quantityMobile")}
              keyboardType="decimal-pad"
              editable={!isArchived}
              className={inputClass}
            />
          </View>
        )}

        <View className="flex-row gap-3">
          <View className="flex-1">
            {isArchived ? (
              <View>
                <Text className="text-sm text-gray-500 dark:text-gray-400 mb-1">
                  {t("create.label.startDate")}
                </Text>
                <Text className="text-sm text-gray-400 dark:text-gray-500 px-3 py-2">
                  {startDate
                    ? dayjs(startDate).format("YYYY/MM/DD")
                    : t("create.placeholder.dueDate")}
                </Text>
              </View>
            ) : (
              <DatePickerField
                value={startDate || getToday()}
                onChange={setStartDate}
                label={t("create.label.startDate")}
              />
            )}
          </View>
          <View className="flex-1">
            <OptionalDatePickerField
              value={dueDate}
              onChange={setDueDate}
              placeholder={t("create.placeholder.dueDate")}
              label={t("create.label.dueDate")}
              disabled={isArchived}
            />
          </View>
        </View>

        <View>
          <Text className="text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
            {t("create.label.memo")}
          </Text>
          <FormTextarea
            value={memo}
            onChangeText={setMemo}
            placeholder={t("edit.placeholder.memo")}
            numberOfLines={3}
            style={{ textAlignVertical: "top" }}
            accessibilityLabel={t("create.label.memo")}
          />
        </View>
      </View>
    </ModalOverlay>
  );
}
