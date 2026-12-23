import { buildDayTargets } from "@packages/domain/goal/dayTargets";

import { getToday } from "../utils/dateUtils";
import type { ActivityBase, CreateGoalPayload, ReactHooks } from "./types";

// biome-ignore lint: i18next TFunction has complex overloads
type TFunc = (...args: any[]) => string;

type UseCreateGoalDialogDeps = {
  react: Pick<ReactHooks, "useState" | "useMemo">;
  // biome-ignore lint: i18next useTranslation has complex overloads
  useTranslation: (...args: any[]) => { t: TFunc };
};

export function createUseCreateGoalDialog<TActivity extends ActivityBase>(
  deps: UseCreateGoalDialogDeps,
) {
  const {
    react: { useState, useMemo },
    useTranslation,
  } = deps;

  return function useCreateGoalDialog(
    activities: TActivity[],
    onCreate: (payload: CreateGoalPayload) => Promise<void>,
  ) {
    const { t } = useTranslation("goal");
    const [activityId, setActivityId] = useState("");
    const [target, setTarget] = useState("1");
    const [startDate, setStartDate] = useState(getToday());
    const [endDate, setEndDate] = useState("");
    const [dayTargetsEnabled, setDayTargetsEnabled] = useState(false);
    const [dayTargetValues, setDayTargetValues] = useState<
      Record<string, string>
    >({});
    const [debtCapEnabled, setDebtCapEnabled] = useState(false);
    const [debtCapValue, setDebtCapValue] = useState("");
    const [submitting, setSubmitting] = useState(false);
    const [errorMsg, setErrorMsg] = useState("");

    const selectedActivity = useMemo(
      () => activities.find((a) => a.id === activityId),
      [activities, activityId],
    );

    const resetForm = () => {
      setActivityId("");
      setTarget("1");
      setStartDate(getToday());
      setEndDate("");
      setDayTargetsEnabled(false);
      setDayTargetValues({});
      setDebtCapEnabled(false);
      setDebtCapValue("");
      setErrorMsg("");
    };

    const handleSubmit = async () => {
      setErrorMsg("");

      if (!activityId) {
        setErrorMsg(t("errorActivityRequired"));
        return;
      }
      const parsedTarget = Number(target);
      if (!Number.isFinite(parsedTarget) || parsedTarget <= 0) {
        setErrorMsg(t("errorInvalidTarget"));
        return;
      }
      if (!startDate) {
        setErrorMsg(t("errorStartDateRequired"));
        return;
      }
      if (endDate && endDate < startDate) {
        setErrorMsg(t("errorInvalidEndDate"));
        return;
      }

      const parsedDebtCap = debtCapEnabled ? Number(debtCapValue) : null;
      if (debtCapEnabled) {
        if (!Number.isFinite(parsedDebtCap) || (parsedDebtCap as number) <= 0) {
          setErrorMsg(t("errorInvalidDebtCap"));
          return;
        }
      }

      setSubmitting(true);
      try {
        await onCreate({
          activityId,
          dailyTargetQuantity: parsedTarget,
          dayTargets: dayTargetsEnabled
            ? buildDayTargets(dayTargetValues)
            : null,
          startDate,
          ...(endDate ? { endDate } : {}),
          debtCap: parsedDebtCap,
        });
        resetForm();
      } catch {
        setErrorMsg(t("errorCreateFailed"));
      } finally {
        setSubmitting(false);
      }
    };

    return {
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
      debtCapEnabled,
      setDebtCapEnabled,
      debtCapValue,
      setDebtCapValue,
      submitting,
      errorMsg,
      selectedActivity,
      resetForm,
      handleSubmit,
    };
  };
}
