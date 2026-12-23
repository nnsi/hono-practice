import { useMemo, useState } from "react";

import { buildCSVContent } from "@packages/domain/csv/csvExport";
import { addDays, getToday } from "@packages/frontend-shared/utils/dateUtils";
import { useTranslation } from "@packages/i18n";
import dayjs from "dayjs";
import {
  EncodingType,
  cacheDirectory,
  writeAsStringAsync,
} from "expo-file-system/legacy";
import * as Sharing from "expo-sharing";
import { CheckCircle, Download } from "lucide-react-native";
import { Text, TouchableOpacity, View } from "react-native";

import { useActivities } from "../../hooks/useActivities";
import { useActivityKinds } from "../../hooks/useActivityKinds";
import { activityLogRepository } from "../../repositories/activityLogRepository";
import { mobileTestIds } from "../../testing/testIds";
import { DatePickerField } from "../common/DatePickerField";
import { ModalOverlay } from "../common/ModalOverlay";

type CSVExportModalProps = {
  visible: boolean;
  onClose: () => void;
};

export function CSVExportModal({ visible, onClose }: CSVExportModalProps) {
  const { t } = useTranslation("csv");
  const { activities } = useActivities();
  const { kinds: allKinds } = useActivityKinds();
  const [startDate, setStartDate] = useState(() => addDays(getToday(), -30));
  const [endDate, setEndDate] = useState(() => getToday());
  const [isExporting, setIsExporting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resultCount, setResultCount] = useState<number | null>(null);

  const activityMap = useMemo(() => {
    const map = new Map<string, { name: string }>();
    for (const a of activities) {
      map.set(a.id, { name: a.name });
    }
    return map;
  }, [activities]);

  const kindMap = useMemo(() => {
    const map = new Map<string, { name: string }>();
    for (const k of allKinds) {
      map.set(k.id, { name: k.name });
    }
    return map;
  }, [allKinds]);

  const handleExport = async () => {
    // Date range validation
    if (!startDate || !endDate) {
      setError(t("exportDateRequired"));
      return;
    }
    if (startDate > endDate) {
      setError(t("exportStartBeforeEnd"));
      return;
    }

    setIsExporting(true);
    setError(null);
    setResultCount(null);

    try {
      const logs = await activityLogRepository.getActivityLogsBetween(
        startDate,
        endDate,
      );

      if (logs.length === 0) {
        setError(t("exportNoData"));
        setIsExporting(false);
        return;
      }

      // Use domain buildCSVContent for proper escaping and kind data
      const csvContent = buildCSVContent(
        logs.map((l) => ({
          activityId: l.activityId,
          activityKindId: l.activityKindId,
          date: l.date,
          quantity: l.quantity,
          memo: l.memo,
        })),
        activityMap,
        kindMap,
      );

      const fileUri = `${cacheDirectory}actiko-export-${dayjs().format("YYYYMMDD-HHmmss")}.csv`;
      await writeAsStringAsync(fileUri, csvContent, {
        encoding: EncodingType.UTF8,
      });

      const isAvailable = await Sharing.isAvailableAsync();
      if (isAvailable) {
        await Sharing.shareAsync(fileUri, {
          mimeType: "text/csv",
          dialogTitle: t("exportModal"),
        });
        setResultCount(logs.length);
      } else {
        setError(t("shareUnavailable"));
      }
    } catch {
      setError(t("exportFailed"));
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <ModalOverlay
      visible={visible}
      onClose={onClose}
      title={t("exportModal")}
      testID={mobileTestIds.csvExport.dialog}
    >
      <View className="gap-4 pb-4">
        <DatePickerField
          value={startDate}
          onChange={setStartDate}
          label={t("startDate")}
        />

        <DatePickerField
          value={endDate}
          onChange={setEndDate}
          label={t("endDate")}
        />

        {/* Error */}
        {error && (
          <View className="p-3 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg">
            <Text className="text-sm text-red-700 dark:text-red-400">
              {error}
            </Text>
          </View>
        )}

        {/* Success */}
        {resultCount !== null && (
          <View className="p-3 bg-green-50 dark:bg-green-900/20 border border-green-200 dark:border-green-800 rounded-lg flex-row items-center">
            <CheckCircle size={16} color="#16a34a" />
            <Text className="text-sm text-green-700 dark:text-green-400 ml-2">
              {resultCount}
              {t("exportCount")}
            </Text>
          </View>
        )}

        <TouchableOpacity
          className={`py-3 rounded-xl items-center flex-row justify-center ${
            isExporting ? "bg-gray-400" : "bg-gray-900"
          }`}
          onPress={handleExport}
          disabled={isExporting}
          accessibilityRole="button"
          accessibilityLabel={isExporting ? t("exporting") : t("exportCSV")}
          testID={mobileTestIds.csvExport.exportButton}
        >
          <Download size={16} color="#ffffff" />
          <Text className="text-white font-bold text-base ml-2">
            {isExporting ? t("exporting") : t("exportCSV")}
          </Text>
        </TouchableOpacity>

        <Text className="text-xs text-gray-400 dark:text-gray-500 text-center">
          {t("exportFormat")}
        </Text>
      </View>
    </ModalOverlay>
  );
}
