import type { ReactNode } from "react";

import { useTranslation } from "@packages/i18n";
import { Crown, Lock } from "lucide-react";

import { usePlan } from "../../hooks/usePlan";

type EntitlementFeature = "apiKey" | "voice" | "watch" | "widget";

type EntitlementGateProps = {
  feature: EntitlementFeature;
  children: ReactNode;
  fallback?: ReactNode;
  /**
   * アップグレード導線のハンドラ。undefined の場合は CTA を表示しない
   * （Web 課金無効時や iOS/Android 経由のみアップグレード可能な場合）。
   */
  onUpgrade?: () => void;
};

const FEATURE_LABEL_KEYS = {
  apiKey: "webGate.apiKeys",
  voice: "webGate.voice",
  watch: "webGate.appleWatch",
  widget: "feature.unlimitedWidgets",
} as const satisfies Record<EntitlementFeature, string>;

/**
 * Pro プラン限定機能のゲートコンポーネント。
 * free プランの場合はアップグレード促進 UI を表示する。
 */
export function EntitlementGate({
  feature,
  children,
  fallback,
  onUpgrade,
}: EntitlementGateProps) {
  const plan = usePlan();
  const { t } = useTranslation(["subscription", "settings"]);

  if (plan === "premium") {
    return <>{children}</>;
  }

  if (fallback) {
    return <>{fallback}</>;
  }

  return (
    <div className="rounded-xl border border-gray-200 p-4 space-y-3">
      <div className="flex items-center gap-2 text-gray-500">
        <Lock size={16} />
        <span className="text-sm font-medium">{t("webGate.title")}</span>
      </div>
      <p className="text-sm text-gray-500 leading-relaxed">
        {t(
          onUpgrade ? "webGate.descriptionWithUpgrade" : "webGate.description",
          { feature: t(FEATURE_LABEL_KEYS[feature]) },
        )}
      </p>
      {onUpgrade && (
        <button
          type="button"
          onClick={onUpgrade}
          className="flex items-center gap-2 px-4 py-2 text-sm bg-black text-white rounded-lg hover:bg-gray-800 transition-colors"
        >
          <Crown size={14} />
          {t("settings:upgradeButton")}
        </button>
      )}
    </div>
  );
}
