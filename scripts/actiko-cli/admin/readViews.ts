import type { z } from "zod";

import {
  formatDate,
  formatDateTime,
  formatLine,
  formatTable,
  formatText,
} from "./format";
import type {
  apiErrorsSchema,
  clientErrorsSchema,
  contactDetailSchema,
  contactListSchema,
  dashboardSchema,
  userDetailSchema,
  userListSchema,
} from "./readSchemas";

const BODY_PREVIEW_LENGTH = 40;

export function dashboardView(data: z.infer<typeof dashboardSchema>): string[] {
  const { apm, clientErrors } = data;
  const lines = [
    `総ユーザー数: ${data.totalUsers}`,
    `問い合わせ件数: ${data.totalContacts}`,
    `直近7日のアクション: ${data.recentActionCount}`,
    `プレミアムユーザー: ${data.premiumUsers}`,
    "",
    "API (直近24時間)",
  ];
  if (apm.totalRequests > 0) {
    lines.push(
      `  総リクエスト数: ${apm.totalRequests}`,
      `  エラー件数 (5xx): ${apm.errorCount}`,
      `  400 Bad Request: ${apm.badRequestCount}`,
      `  エラーレート: ${apm.errorRate}%`,
      `  平均レスポンスタイム: ${apm.avgResponseTimeMs} ms`,
    );
  } else {
    lines.push("  データなし (backend の CF_WORKERS_TOKEN 未設定の場合を含む)");
  }
  lines.push(
    "",
    "クライアントエラー (直近24時間)",
    `  web: ${clientErrors.web}`,
    `  ios: ${clientErrors.ios}`,
    `  android: ${clientErrors.android}`,
  );
  return lines;
}

export function userListView({
  items,
}: z.infer<typeof userListSchema>): string[] {
  return formatTable(
    ["ID", "登録日", "ログインID", "名前"],
    items.map((user) => [
      formatLine(user.id),
      formatDateTime(user.createdAt),
      formatLine(user.loginId),
      formatLine(user.name),
    ]),
  );
}

function formatPeriod(start: string | null, end: string | null): string {
  if (!start && !end) return "-";
  return `${start ? formatDate(start) : ""} 〜 ${end ? formatDate(end) : ""}`.trim();
}

export function userDetailView({
  user,
  subscription,
  subscriptionHistory,
}: z.infer<typeof userDetailSchema>): string[] {
  const lines = [
    `ID: ${formatLine(user.id)}`,
    `名前: ${formatLine(user.name)}`,
    `ログインID: ${formatLine(user.loginId)}`,
    `登録日: ${formatDateTime(user.createdAt)}`,
    "",
    "サブスクリプション",
  ];
  if (subscription) {
    const { paymentProvider, currentPeriodStart, currentPeriodEnd } =
      subscription;
    lines.push(
      `  プラン: ${formatLine(subscription.plan)}`,
      `  ステータス: ${formatLine(subscription.status)}`,
      `  支払いプロバイダ: ${paymentProvider === "admin_manual" ? "手動付与" : formatLine(paymentProvider)}`,
      `  期間: ${formatPeriod(currentPeriodStart, currentPeriodEnd)}`,
    );
  } else {
    lines.push("  なし");
  }
  lines.push("", "変更履歴");
  if (subscriptionHistory.length === 0) return [...lines, "  なし"];
  const table = formatTable(
    ["日時", "イベント", "プラン", "ステータス", "ソース"],
    subscriptionHistory.map((item) => [
      formatDateTime(item.createdAt),
      formatLine(item.eventType),
      formatLine(item.plan),
      formatLine(item.status),
      item.source === "admin_manual" ? "手動" : formatLine(item.source),
    ]),
  );
  return [...lines, ...table.map((line) => `  ${line}`)];
}

export function contactListView({
  items,
}: z.infer<typeof contactListSchema>): string[] {
  return formatTable(
    ["ID", "受信日", "メールアドレス", "カテゴリ", "内容"],
    items.map((contact) => [
      formatLine(contact.id),
      formatDateTime(contact.createdAt),
      formatLine(contact.email),
      formatLine(contact.category),
      formatLine(contact.body, BODY_PREVIEW_LENGTH),
    ]),
  );
}

export function contactDetailView(
  contact: z.infer<typeof contactDetailSchema>,
): string[] {
  return [
    `ID: ${formatLine(contact.id)}`,
    `メールアドレス: ${formatLine(contact.email)}`,
    `カテゴリ: ${formatLine(contact.category)}`,
    `受信日: ${formatDateTime(contact.createdAt)}`,
    `IPアドレス: ${formatLine(contact.ipAddress)}`,
    `ユーザーID: ${contact.userId ? formatLine(contact.userId) : "未ログイン"}`,
    "",
    formatText(contact.body),
  ];
}

const NO_ERRORS = "直近24時間のエラーはありません";

export function clientErrorsView(
  errors: z.infer<typeof clientErrorsSchema>,
): string[] {
  if (errors.length === 0) return [NO_ERRORS];
  return errors.flatMap((error) => [
    `${formatDateTime(error.timestamp)}  ${formatLine(error.errorType)}  画面: ${formatLine(error.screen)}`,
    `  ${formatLine(error.message)}`,
  ]);
}

export function apiErrorsView(
  errors: z.infer<typeof apiErrorsSchema>,
): string[] {
  if (errors.length === 0) return [NO_ERRORS];
  return errors.flatMap((error) => [
    `${formatDateTime(error.timestamp)}  ${error.status}  ${formatLine(error.method)} ${formatLine(error.path)}  ${error.durationMs}ms`,
    `  ${formatLine(error.error)}`,
  ]);
}
