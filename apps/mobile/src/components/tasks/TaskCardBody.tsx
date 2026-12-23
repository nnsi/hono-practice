import { useTranslation } from "@packages/i18n";
import dayjs from "dayjs";
import { CalendarDays, FileText, Repeat } from "lucide-react-native";
import { Image, Text, TouchableOpacity, View } from "react-native";

type LinkedActivity = {
  name: string;
  emoji?: string;
  iconType?: "emoji" | "upload" | "generate";
  iconUrl?: string | null;
  iconThumbnailUrl?: string | null;
  quantityUnit?: string;
};

type LinkedKind = { name: string };
type IconBlob = { base64: string; mimeType: string };

type TaskCardBodyProps = {
  title: string;
  testID?: string;
  completed: boolean;
  doneDate?: string | null;
  startDate?: string | null;
  dueDate?: string | null;
  memo?: string | null;
  quantity: number | null;
  activityId?: string | null;
  scheduleId?: string | null;
  linkedActivity: LinkedActivity | null;
  linkedKind: LinkedKind | null;
  iconBlobMap: Map<string, IconBlob>;
  onEdit: () => void;
};

export function TaskCardBody({
  title,
  testID,
  completed,
  doneDate,
  startDate,
  dueDate,
  memo,
  quantity,
  activityId,
  scheduleId,
  linkedActivity,
  linkedKind,
  iconBlobMap,
  onEdit,
}: TaskCardBodyProps) {
  const { t } = useTranslation("task");
  const iconBlob = activityId ? iconBlobMap.get(activityId) : undefined;

  return (
    <TouchableOpacity
      className="flex-1 min-w-0"
      onPress={onEdit}
      testID={testID}
    >
      <View className="flex-row items-center gap-1">
        <Text
          className={`text-sm font-medium flex-shrink ${
            completed || doneDate
              ? "line-through text-gray-500 dark:text-gray-400"
              : "text-gray-900 dark:text-gray-100"
          }`}
          numberOfLines={1}
        >
          {title}
        </Text>
        {scheduleId != null && (
          <Repeat
            size={14}
            color="#3b82f6"
            accessibilityLabel={t("card.repeat")}
          />
        )}
      </View>

      {linkedActivity && (
        <View className="flex-row items-center gap-1 mt-0.5">
          {linkedActivity.iconType === "upload" &&
          (iconBlob ||
            linkedActivity.iconThumbnailUrl ||
            linkedActivity.iconUrl) ? (
            <Image
              source={{
                uri: iconBlob
                  ? `data:${iconBlob.mimeType};base64,${iconBlob.base64}`
                  : (linkedActivity.iconThumbnailUrl ||
                      linkedActivity.iconUrl)!,
              }}
              style={{ width: 14, height: 14, borderRadius: 3 }}
              resizeMode="cover"
            />
          ) : linkedActivity.emoji ? (
            <Text className="text-xs">{linkedActivity.emoji}</Text>
          ) : null}
          <Text className="text-xs text-blue-600 dark:text-blue-400">
            {linkedActivity.name}
            {linkedKind ? ` · ${linkedKind.name}` : ""}
            {quantity !== null
              ? ` · ${quantity}${linkedActivity.quantityUnit ? ` ${linkedActivity.quantityUnit}` : ""}`
              : ""}
          </Text>
        </View>
      )}

      {(startDate || dueDate) && (
        <View className="flex-row items-center gap-1 mt-0.5">
          <CalendarDays size={12} color="#9ca3af" />
          <Text className="text-xs text-gray-500 dark:text-gray-400">
            {startDate && dayjs(startDate).format("MM/DD")}
            {startDate && dueDate && " - "}
            {dueDate && dayjs(dueDate).format("MM/DD")}
          </Text>
          {doneDate && (
            <Text className="text-xs text-green-600 dark:text-green-400 ml-2">
              {t("card.completed", {
                date: dayjs(doneDate).format("MM/DD"),
              })}
            </Text>
          )}
        </View>
      )}

      {memo ? (
        <View className="flex-row items-center gap-1 mt-0.5">
          <FileText size={12} color="#9ca3af" />
          <Text
            className="text-xs text-gray-400 dark:text-gray-500 flex-1"
            numberOfLines={1}
          >
            {memo}
          </Text>
        </View>
      ) : null}
    </TouchableOpacity>
  );
}
