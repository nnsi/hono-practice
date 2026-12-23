import { useTranslation } from "@packages/i18n";
import { Check, Crown, Loader2, X } from "lucide-react";

import { ModalOverlay } from "../common/ModalOverlay";

type UpgradeModalProps = {
  onClose: () => void;
  onUpgrade: () => void;
  isLoading: boolean;
  error: Error | null;
};

const FREE_FEATURES = [
  "webPlan.recordActivities",
  "webPlan.setGoals",
  "webPlan.stats",
  "webPlan.csv",
] as const;

const PRO_FEATURES = [
  "webPlan.allFreeFeatures",
  "webPlan.apiKeys",
  "webPlan.voicePlanned",
  "webPlan.appleWatchPlanned",
  "webPlan.unlimitedWidgetsPlanned",
] as const;

type FeatureKey =
  | (typeof FREE_FEATURES)[number]
  | (typeof PRO_FEATURES)[number];

export function UpgradeModal({
  onClose,
  onUpgrade,
  isLoading,
  error,
}: UpgradeModalProps) {
  const { t } = useTranslation(["subscription", "settings"]);

  return (
    <ModalOverlay onClose={onClose}>
      <div className="bg-white rounded-2xl w-full max-w-sm mx-auto shadow-xl">
        <div className="flex items-center justify-between p-4 border-b border-gray-100">
          <div className="flex items-center gap-2">
            <Crown size={20} className="text-amber-500" />
            <h2 className="text-lg font-bold">{t("settings:upgradeButton")}</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg hover:bg-gray-100 transition-colors"
          >
            <X size={20} className="text-gray-400" />
          </button>
        </div>

        <div className="p-4 space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <PlanColumn title="Free" features={FREE_FEATURES} />
            <PlanColumn title="Pro" features={PRO_FEATURES} highlighted />
          </div>

          <div className="text-center">
            <p className="text-2xl font-bold">
              ¥550
              <span className="text-sm font-normal text-gray-500">
                /{t("perMonthUnit")}
              </span>
            </p>
          </div>

          {error && (
            <p className="text-sm text-red-600 text-center">
              {t("checkoutError")}
            </p>
          )}

          <button
            type="button"
            onClick={onUpgrade}
            disabled={isLoading}
            className="w-full py-3 bg-black text-white rounded-xl font-medium hover:bg-gray-800 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
          >
            {isLoading ? (
              <>
                <Loader2 size={18} className="animate-spin" />
                {t("processing")}
              </>
            ) : (
              t("upgrade")
            )}
          </button>

          <button
            type="button"
            onClick={onClose}
            className="w-full py-2 text-sm text-gray-500 hover:text-gray-700 transition-colors"
          >
            {t("later")}
          </button>
        </div>
      </div>
    </ModalOverlay>
  );
}

type PlanColumnProps = {
  title: string;
  features: readonly FeatureKey[];
  highlighted?: boolean;
};

function PlanColumn({ title, features, highlighted }: PlanColumnProps) {
  const { t } = useTranslation("subscription");

  return (
    <div
      className={`rounded-xl p-3 ${highlighted ? "bg-amber-50 border border-amber-200" : "bg-gray-50 border border-gray-200"}`}
    >
      <h3
        className={`text-sm font-semibold mb-2 ${highlighted ? "text-amber-700" : "text-gray-600"}`}
      >
        {title}
      </h3>
      <ul className="space-y-1.5">
        {features.map((feature) => (
          <li key={feature} className="flex items-start gap-1.5">
            <Check
              size={14}
              className={`shrink-0 mt-0.5 ${highlighted ? "text-amber-500" : "text-gray-400"}`}
            />
            <span className="text-xs text-gray-700">{t(feature)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
