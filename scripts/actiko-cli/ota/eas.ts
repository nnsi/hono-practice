import path from "node:path";

import { z } from "zod";

import { CliError } from "../errors";
import type { CliDeps } from "../types";
import type { MobileEnv } from "./envFile";

export type OtaPlatform = "ios" | "android";

export const CHANNEL = "preview";
const ENVIRONMENT = "preview";

// 以下の形は eas-cli 24.8.0 の実装と実出力に合わせている。
// eas は値が null の項目を JSON から落とすので、無い項目は「取得できなかった」とみなす。
const buildSchema = z.object({
  id: z.string(),
  status: z.string(),
  platform: z.string(),
  createdAt: z.string(),
  app: z.object({
    id: z.string(),
    slug: z.string(),
    ownerAccount: z.object({ name: z.string() }),
  }),
  updateChannel: z.object({ name: z.string() }).optional(),
  runtime: z.object({ version: z.string() }).optional(),
  gitCommitHash: z.string().optional(),
});
type Build = z.infer<typeof buildSchema>;

const planSchema = z.object({
  used: z.number().nonnegative(),
  // eas は指標を取得できないと limit を 0 で埋めるため、0 は取得失敗とみなす
  limit: z.number().positive(),
  percentUsed: z.number().nonnegative(),
});
const usageSchema = z.object({
  updates: z.object({
    uniqueUpdaters: z.object({
      plan: planSchema,
      overage: z.object({ count: z.number(), costCents: z.number() }),
    }),
    bandwidth: z.object({
      plan: z.object({
        usedBytes: planSchema.shape.used,
        limitBytes: planSchema.shape.limit,
        percentUsed: planSchema.shape.percentUsed,
      }),
      overage: z.object({ usedBytes: z.number(), costCents: z.number() }),
    }),
    overageCostCents: z.number(),
  }),
});

const updateSchema = z.object({
  id: z.string(),
  group: z.string(),
  platform: z.string(),
  runtimeVersion: z.string(),
});
export type PublishedUpdate = z.infer<typeof updateSchema>;

export type BaseBuild = {
  id: string;
  commit: string;
  runtimeVersion: string;
  createdAt: string;
  /** Dashboard の URL に使う、EAS が返したアカウント名とプロジェクト名 */
  accountName: string;
  projectSlug: string;
};

function runInMobile(
  deps: CliDeps,
  mobileEnv: MobileEnv,
  bin: string,
  args: string[],
) {
  return deps.run(process.execPath, [path.join(deps.repoRoot, bin), ...args], {
    cwd: path.join(deps.repoRoot, "apps/mobile"),
    env: mobileEnv.childEnv,
  });
}

function runEas(deps: CliDeps, mobileEnv: MobileEnv, args: string[]) {
  const result = runInMobile(
    deps,
    mobileEnv,
    "node_modules/eas-cli/bin/run",
    args,
  );
  if (result.status !== 0) {
    // eas は --json でも、JSON 出力へ切り替える前のエラーを stdout に書く
    const output = `${result.stdout}\n${result.stderr}`;
    if (/log in with .*eas login|Not logged in/i.test(output)) {
      throw new CliError(
        "EAS にログインしていません。eas login でログインしてから、もう一度実行してください。",
      );
    }
    throw new CliError(
      `eas ${args[0]} に失敗しました。\n${tail(mobileEnv.redact(output))}`,
    );
  }
  return result.stdout;
}

function tail(text: string): string {
  return text
    .split("\n")
    .filter((line) => line.trim())
    .slice(-20)
    .join("\n");
}

/** 中身を出さないよう、解釈できなかったときは undefined だけを返す */
function parseJson<T>(schema: z.ZodType<T>, stdout: string): T | undefined {
  // JSON の前に警告などの行が混ざることがあるので、行頭の括弧から読む
  const start = stdout.search(/^[[{]/m);
  if (start < 0) return undefined;
  try {
    return schema.safeParse(JSON.parse(stdout.slice(start))).data;
  } catch {
    return undefined;
  }
}

export function findBaseBuild(
  deps: CliDeps,
  mobileEnv: MobileEnv,
  platform: OtaPlatform,
  buildId: string | undefined,
): BaseBuild {
  const build =
    buildId === undefined
      ? findLatestBuild(deps, mobileEnv, platform)
      : parseJson(
          buildSchema,
          runEas(deps, mobileEnv, ["build:view", buildId, "--json"]),
        );
  if (!build) {
    throw new CliError("基準 build の情報を解釈できません。");
  }

  const mismatches = [
    build.app.id !== mobileEnv.easProjectId && "別のプロジェクトの build",
    build.updateChannel?.name !== CHANNEL &&
      `channel が ${build.updateChannel?.name ?? "不明"}`,
    build.platform.toLowerCase() !== platform &&
      `platform が ${build.platform.toLowerCase()}`,
    build.status !== "FINISHED" && `状態が ${build.status}`,
  ].filter((reason) => reason !== false);
  if (mismatches.length > 0) {
    throw new CliError(
      `build ${build.id} は ${CHANNEL} / ${platform} の基準にできません (${mismatches.join("、")})。`,
    );
  }
  if (!build.gitCommitHash || !/^[0-9a-f]{40}$/.test(build.gitCommitHash)) {
    throw new CliError(`基準 build ${build.id} の commit を取得できません。`);
  }
  if (!build.runtime) {
    throw new CliError(
      `基準 build ${build.id} の runtimeVersion を取得できません。`,
    );
  }
  return {
    id: build.id,
    commit: build.gitCommitHash,
    runtimeVersion: build.runtime.version,
    createdAt: build.createdAt,
    accountName: build.app.ownerAccount.name,
    projectSlug: build.app.slug,
  };
}

function findLatestBuild(
  deps: CliDeps,
  mobileEnv: MobileEnv,
  platform: OtaPlatform,
): Build | undefined {
  const builds = parseJson(
    z.array(buildSchema),
    runEas(deps, mobileEnv, [
      "build:list",
      "--channel",
      CHANNEL,
      "--platform",
      platform,
      "--status",
      "finished",
      "--json",
      "--non-interactive",
    ]),
  );
  if (builds?.length === 0) {
    throw new CliError(
      `${CHANNEL} / ${platform} の完了した build がありません。`,
    );
  }
  return builds?.reduce((latest, build) =>
    Date.parse(build.createdAt) > Date.parse(latest.createdAt) ? build : latest,
  );
}

export function resolveRuntimeVersion(
  deps: CliDeps,
  mobileEnv: MobileEnv,
  platform: OtaPlatform,
): string {
  const result = runInMobile(
    deps,
    mobileEnv,
    "apps/mobile/node_modules/expo/bin/cli",
    ["config", "--json", "--type", "public"],
  );
  if (result.status !== 0) {
    throw new CliError(
      `app.config.ts を解決できません。\n${tail(mobileEnv.redact(result.stderr))}`,
    );
  }
  // policy 形式 (オブジェクト) は照合できないので、文字列だけを受け付ける
  const platformConfig = z
    .object({ runtimeVersion: z.string().optional() })
    .optional();
  const config = parseJson(
    z.object({
      runtimeVersion: z.string().optional(),
      ios: platformConfig,
      android: platformConfig,
    }),
    result.stdout,
  );
  const runtimeVersion =
    config?.[platform]?.runtimeVersion ?? config?.runtimeVersion;
  if (!runtimeVersion) {
    throw new CliError("app.config.ts の runtimeVersion を取得できません。");
  }
  return runtimeVersion;
}

/** 利用枠に余裕があることを確かめ、表示用の要約を返す */
export function checkUpdateUsage(deps: CliDeps, mobileEnv: MobileEnv): string {
  const usage = parseJson(
    usageSchema,
    runEas(deps, mobileEnv, [
      "account:usage",
      mobileEnv.easOwner,
      "--json",
      "--non-interactive",
    ]),
  );
  if (!usage) throw new CliError("EAS Update の利用枠を解釈できません。");

  const { uniqueUpdaters, bandwidth, overageCostCents } = usage.updates;
  const toGiB = (bytes: number) => (bytes / 1024 ** 3).toFixed(2);
  const summary = [
    `利用者 ${uniqueUpdaters.plan.used}/${uniqueUpdaters.plan.limit} (${uniqueUpdaters.plan.percentUsed}%)`,
    `帯域 ${toGiB(bandwidth.plan.usedBytes)}/${toGiB(bandwidth.plan.limitBytes)} GiB (${bandwidth.plan.percentUsed}%)`,
  ].join("、");

  const exceeded =
    uniqueUpdaters.plan.percentUsed >= 100 ||
    uniqueUpdaters.plan.used >= uniqueUpdaters.plan.limit ||
    bandwidth.plan.percentUsed >= 100 ||
    bandwidth.plan.usedBytes >= bandwidth.plan.limitBytes ||
    uniqueUpdaters.overage.count > 0 ||
    uniqueUpdaters.overage.costCents > 0 ||
    bandwidth.overage.usedBytes > 0 ||
    bandwidth.overage.costCents > 0 ||
    overageCostCents > 0;
  if (exceeded) {
    throw new CliError(
      `EAS Update の利用枠が上限に達しているか、超過しています: ${summary}`,
    );
  }
  return summary;
}

/** 配信を 1 回だけ実行する。結果を解釈できなければ undefined を返す */
export function publishUpdate(
  deps: CliDeps,
  mobileEnv: MobileEnv,
  platform: OtaPlatform,
  message: string,
): PublishedUpdate[] | undefined {
  return parseJson(
    z.array(updateSchema),
    runEas(deps, mobileEnv, [
      "update",
      "--channel",
      CHANNEL,
      "--environment",
      ENVIRONMENT,
      "--platform",
      platform,
      "--clear-cache",
      "--message",
      message,
      "--json",
      "--non-interactive",
    ]),
  );
}

export function getUpdatesUrl(build: BaseBuild, group?: string): string {
  const base = `https://expo.dev/accounts/${encodeURIComponent(build.accountName)}/projects/${encodeURIComponent(build.projectSlug)}/updates`;
  return group ? `${base}/${encodeURIComponent(group)}` : base;
}
