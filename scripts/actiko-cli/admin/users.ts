import { parseArgs } from "node:util";

import { z } from "zod";

import { CliError, RequestRejectedError, UsageError } from "../errors";
import type { AdminDeps } from "../types";
import { requireAdminApiClient } from "./apiClient";
import { type AdminEnvironment, parseEnvironment } from "./environment";

const PLANS = ["free", "premium"] as const;
const STATUSES = ["trial", "active", "paused", "cancelled", "expired"] as const;

export const USERS_USAGE = `  pnpm actiko admin users set-subscription <id> --env <local|stg|production>
      --plan <${PLANS.join("|")}> --status <${STATUSES.join("|")}>
      [--period-start <YYYY-MM-DD|none>] [--period-end <YYYY-MM-DD|none>] [--dry-run] [--json]
    サブスクリプションを手動で変更する。期間は省略すると今の値のまま、none で消す
  pnpm actiko admin users delete <id> --env <local|stg|production>
      --confirm-login-id <対象のログイン ID> [--dry-run] [--json]
    ユーザーと全データを物理削除する。取り消せない

  --dry-run  内容を表示するだけで変更しない
  --json     結果を JSON で標準出力に出す (変更前の表示は標準エラーに出す)`;

const subscriptionSchema = z.object({
  plan: z.string(),
  status: z.string(),
  currentPeriodStart: z.string().nullable(),
  currentPeriodEnd: z.string().nullable(),
  paymentProvider: z.string().nullable(),
  paymentProviderId: z.string().nullable(),
});
type SubscriptionView = z.infer<typeof subscriptionSchema>;

const userDetailSchema = z.object({
  user: z.object({
    id: z.string(),
    loginId: z.string(),
    name: z.string().nullable(),
  }),
  subscription: subscriptionSchema.nullable(),
});
type User = z.infer<typeof userDetailSchema>["user"];

const deletionSchema = z.object({
  deletedUserId: z.string(),
  deletionCounts: z.record(z.string(), z.number()),
});

const SUBSCRIPTION_LABELS: [keyof SubscriptionView, string][] = [
  ["plan", "プラン"],
  ["status", "ステータス"],
  ["currentPeriodStart", "期間開始"],
  ["currentPeriodEnd", "期間終了"],
  ["paymentProvider", "決済元"],
  ["paymentProviderId", "決済元の ID"],
];

type CommonOptions = {
  environment: AdminEnvironment;
  id: string;
  dryRun: boolean;
  json: boolean;
};

const COMMON_ARGS = {
  env: { type: "string" },
  "dry-run": { type: "boolean" },
  json: { type: "boolean" },
} as const;

function orUsageError<T>(parse: () => T): T {
  try {
    return parse();
  } catch {
    throw new UsageError("引数が正しくありません");
  }
}

function parseCommon(
  values: { env?: string; "dry-run"?: boolean; json?: boolean },
  positionals: string[],
): CommonOptions {
  const [id, ...extra] = positionals;
  if (extra.length > 0 || !z.guid().safeParse(id).success) {
    throw new UsageError("ユーザー ID (UUID) を 1 つ指定してください");
  }
  return {
    environment: parseEnvironment(values.env),
    id,
    dryRun: values["dry-run"] ?? false,
    json: values.json ?? false,
  };
}

function parseChoice<T extends string>(
  name: string,
  choices: readonly T[],
  value: string | undefined,
): T {
  const choice = choices.find((candidate) => candidate === value);
  if (!choice) {
    throw new UsageError(
      `${name} は ${choices.join(" / ")} のいずれかを指定してください`,
    );
  }
  return choice;
}

/** 省略は undefined (今の値のまま)、none は null (消す) */
function parsePeriod(
  name: string,
  value: string | undefined,
): string | null | undefined {
  if (value === undefined) return undefined;
  if (value === "none") return null;
  if (!z.iso.date().safeParse(value).success) {
    throw new UsageError(
      `${name} は実在する日付 (YYYY-MM-DD) か none で指定してください`,
    );
  }
  return value;
}

/** 利用者が決めた文字列で端末の表示を崩されないよう、制御文字と書式文字を記号にする */
function quote(value: string): string {
  return JSON.stringify(value).replace(
    /[\p{Cc}\p{Cf}\u2028\u2029]/gu,
    (char) => `\\u{${char.codePointAt(0)?.toString(16)}}`,
  );
}

function describeTarget(environment: AdminEnvironment, user: User): string[] {
  return [
    `環境: ${environment}`,
    `ID: ${user.id}`,
    `ログイン ID: ${quote(user.loginId)}`,
    `名前: ${user.name === null ? "なし" : quote(user.name)}`,
  ];
}

function describeSubscription(subscription: SubscriptionView | null): string[] {
  if (!subscription) return ["  なし"];
  return SUBSCRIPTION_LABELS.map(
    ([key, label]) => `  ${label}: ${subscription[key] ?? "なし"}`,
  );
}

type Client = Awaited<ReturnType<typeof requireAdminApiClient>>;

function fetchUser(client: Client, id: string) {
  return client.request(`/admin/users/${id}`, userDetailSchema);
}

/** 変更を 1 回だけ送る。断られたと分かる場合を除き、確かめ方を案内する */
async function sendOnce<T>(
  { environment, id }: CommonOptions,
  send: () => Promise<T>,
): Promise<T> {
  try {
    return await send();
  } catch (error) {
    if (!(error instanceof CliError) || error instanceof RequestRejectedError) {
      throw error;
    }
    throw new CliError(
      `${error.message}\n変更が済んだかどうか分かりません。自動では再試行しません。再実行の前に pnpm actiko admin users show ${id} --env ${environment} で確かめてください`,
      error.exitCode,
    );
  }
}

async function setSubscription(argv: string[], deps: AdminDeps): Promise<void> {
  const { values, positionals } = orUsageError(() =>
    parseArgs({
      args: argv,
      allowPositionals: true,
      options: {
        ...COMMON_ARGS,
        plan: { type: "string" },
        status: { type: "string" },
        "period-start": { type: "string" },
        "period-end": { type: "string" },
      },
    }),
  );
  const options = parseCommon(values, positionals);
  // undefined の項目は JSON にすると消えるため、省略した期間は送られない
  const change = {
    plan: parseChoice("--plan", PLANS, values.plan),
    status: parseChoice("--status", STATUSES, values.status),
    currentPeriodStart: parsePeriod("--period-start", values["period-start"]),
    currentPeriodEnd: parsePeriod("--period-end", values["period-end"]),
  };
  const { environment, id, dryRun, json } = options;
  const report = json ? deps.err : deps.out;

  const client = await requireAdminApiClient(environment, deps);
  const { user, subscription: before } = await fetchUser(client, id);
  const periodAfter = (
    value: string | null | undefined,
    current: string | null | undefined,
  ) =>
    value === undefined
      ? (current ?? null)
      : value && new Date(value).toISOString();
  const planned: SubscriptionView = {
    plan: change.plan,
    status: change.status,
    currentPeriodStart: periodAfter(
      change.currentPeriodStart,
      before?.currentPeriodStart,
    ),
    currentPeriodEnd: periodAfter(
      change.currentPeriodEnd,
      before?.currentPeriodEnd,
    ),
    // API は手動の変更で決済元を必ずこの値にする
    paymentProvider: "admin_manual",
    paymentProviderId: null,
  };
  for (const line of [
    ...describeTarget(environment, user),
    "変更前:",
    ...describeSubscription(before),
    "変更後:",
    ...describeSubscription(planned),
  ]) {
    report(line);
  }

  const after = dryRun
    ? planned
    : await sendOnce(options, () =>
        client.request(`/admin/users/${id}/subscription`, subscriptionSchema, {
          method: "PUT",
          json: change,
        }),
      );
  if (json) {
    deps.out(JSON.stringify({ environment, dryRun, user, before, after }));
  } else if (dryRun) {
    deps.out("--dry-run のため、変更していません");
  } else {
    deps.out("変更しました。API が返した値:");
    for (const line of describeSubscription(after)) deps.out(line);
  }
}

async function deleteUser(argv: string[], deps: AdminDeps): Promise<void> {
  const { values, positionals } = orUsageError(() =>
    parseArgs({
      args: argv,
      allowPositionals: true,
      options: { ...COMMON_ARGS, "confirm-login-id": { type: "string" } },
    }),
  );
  const options = parseCommon(values, positionals);
  const loginIdConfirmation = values["confirm-login-id"];
  if (!loginIdConfirmation) {
    throw new UsageError(
      "--confirm-login-id に削除するユーザーのログイン ID を指定してください",
    );
  }
  const { environment, id, dryRun, json } = options;
  const report = json ? deps.err : deps.out;

  const client = await requireAdminApiClient(environment, deps);
  const { user } = await fetchUser(client, id);
  for (const line of describeTarget(environment, user)) report(line);
  report("このユーザーと紐づく全データを物理削除します。取り消せません。");
  if (loginIdConfirmation !== user.loginId) {
    throw new CliError(
      "--confirm-login-id が対象のログイン ID と一致しません。削除していません",
    );
  }

  if (dryRun) {
    if (json) deps.out(JSON.stringify({ environment, dryRun, user }));
    else deps.out("--dry-run のため、削除していません");
    return;
  }
  const result = await sendOnce(options, () =>
    client.request(`/admin/users/${id}`, deletionSchema, {
      method: "DELETE",
      json: { loginIdConfirmation },
    }),
  );
  if (json) {
    deps.out(JSON.stringify({ environment, dryRun, user, ...result }));
    return;
  }
  deps.out(`削除しました: ${result.deletedUserId}`);
  deps.out("削除件数:");
  for (const [name, count] of Object.entries(result.deletionCounts)) {
    deps.out(`  ${name}: ${count}`);
  }
}

const COMMANDS = new Map([
  ["set-subscription", setSubscription],
  ["delete", deleteUser],
]);

export async function runUsers(argv: string[], deps: AdminDeps): Promise<void> {
  const [name = "", ...args] = argv;
  const command = COMMANDS.get(name);
  if (!command) {
    throw new UsageError(`不明なコマンドです: admin users ${name}`);
  }
  await command(args, deps);
}
