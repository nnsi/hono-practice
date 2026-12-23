import { roundQuantity } from "@packages/domain/formatting";

// roundQuantity は domain 層に移動 — 後方互換のため re-export
export { roundQuantity };

// biome-ignore lint: i18next TFunction has complex overloads
type TFunc = (...args: any[]) => string;

function formatDuration(hours: number, minutes: number, t: TFunc): string {
  if (hours === 0) return t("stats:durationMinutes", { minutes });
  if (minutes === 0) return t("stats:durationHours", { hours });
  return t("stats:durationHoursMinutes", { hours, minutes });
}

/**
 * 数量を単位つきで表示用に整形する。
 * 単位の判定に使う「時間」「分」はユーザーが入力したデータとの照合で、
 * 出力の「N時間M分」は t (stats:duration*) で訳す。
 */
export function formatQuantityWithUnit(
  quantity: number,
  unit: string,
  t: TFunc,
): string {
  if (unit === "時間" || unit === "hour" || unit === "hours") {
    const hours = Math.floor(quantity);
    const minutes = Math.round((quantity - hours) * 60);
    return formatDuration(hours, minutes, t);
  }
  if (unit === "分" || unit === "minute" || unit === "minutes") {
    const totalMinutes = Math.round(quantity);
    const hours = Math.floor(totalMinutes / 60);
    const minutes = totalMinutes % 60;
    return formatDuration(hours, minutes, t);
  }
  const rounded = roundQuantity(quantity);
  return `${rounded.toLocaleString()}${unit}`;
}
