import { parseArgs } from "node:util";

import { hasNativeMobileChanges } from "../../mobile-ota-safety.js";
import { CliError, UsageError } from "../errors";
import type { CliDeps } from "../types";
import {
  type BaseBuild,
  CHANNEL,
  type OtaPlatform,
  type PublishedUpdate,
  checkUpdateUsage,
  findBaseBuild,
  getUpdatesUrl,
  publishUpdate,
  resolveRuntimeVersion,
} from "./eas";
import { loadMobileEnv } from "./envFile";
import {
  assertBundledFilesCommitted,
  assertCommitExists,
  formatFiles,
  getHeadCommit,
  listChangedFiles,
} from "./git";

export const OTA_USAGE = `使い方:
  pnpm actiko ota stg --platform <ios|android> --message <変更の要約> [オプション]

stg (preview channel) へ EAS Update を配信します。確認のどれかで止まれば配信しません。

オプション:
  --platform <ios|android>  配信先 (必須。1 回に 1 つ)
  --message <文>            変更の要約 (必須)
  --build <EAS build ID>    基準にする build (省略時は preview の最新の完了 build)
  --env-file <path>         環境変数ファイル (省略時は apps/mobile/.env。無ければ本体の作業ツリーの同じファイル)
  --dry-run                 確認だけ行い、配信しない`;

type OtaOptions = {
  platform: OtaPlatform;
  message: string;
  build?: string;
  envFile?: string;
  dryRun: boolean;
};

function parseOtaArgs(args: string[]): OtaOptions {
  const { values, positionals } = parseOrThrowUsage(args);
  if (positionals.length !== 1 || positionals[0] !== "stg") {
    throw new UsageError("配信先は stg だけを指定できます。");
  }
  const { platform, build } = values;
  if (platform !== "ios" && platform !== "android") {
    throw new UsageError("--platform に ios か android を指定してください。");
  }
  const message = values.message?.trim();
  if (!message) {
    throw new UsageError("--message に変更の要約を指定してください。");
  }
  if (
    build !== undefined &&
    !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(build)
  ) {
    throw new UsageError("--build に EAS build ID (UUID) を指定してください。");
  }
  return {
    platform,
    message,
    build,
    envFile: values["env-file"],
    dryRun: values["dry-run"] ?? false,
  };
}

function parseOrThrowUsage(args: string[]) {
  try {
    return parseArgs({
      args,
      allowPositionals: true,
      options: {
        platform: { type: "string" },
        message: { type: "string" },
        build: { type: "string" },
        "env-file": { type: "string" },
        "dry-run": { type: "boolean" },
      },
    });
  } catch (error) {
    throw new UsageError(
      `引数を解釈できません: ${error instanceof Error ? error.message : ""}`,
    );
  }
}

export function runOta(args: string[], deps: CliDeps): void {
  const options = parseOtaArgs(args);
  const { platform } = options;

  const mobileEnv = loadMobileEnv(deps, options.envFile);
  assertBundledFilesCommitted(deps);
  const head = getHeadCommit(deps);

  deps.out(`${CHANNEL} / ${platform} の配信条件を確認しています…`);
  const build = findBaseBuild(deps, mobileEnv, platform, options.build);
  assertCommitExists(deps, build.commit);

  const runtimeVersion = resolveRuntimeVersion(deps, mobileEnv, platform);
  if (runtimeVersion !== build.runtimeVersion) {
    throw new CliError(
      `runtimeVersion が一致しません (基準 build: ${build.runtimeVersion}、app.config.ts: ${runtimeVersion})。`,
    );
  }

  const changedFiles = listChangedFiles(deps, build.commit, head);
  const nativeFiles = changedFiles.filter((file) =>
    hasNativeMobileChanges([file]),
  );
  if (nativeFiles.length > 0) {
    throw new CliError(
      `基準 build ${build.id} (commit ${build.commit}) 以降に native 変更があるため、OTA では配信できません:\n${formatFiles(nativeFiles)}`,
    );
  }

  const usage = checkUpdateUsage(deps, mobileEnv);

  deps.out(`配信する commit: ${head}`);
  deps.out(
    `基準 build: ${build.id} (commit ${build.commit}、${build.createdAt})`,
  );
  deps.out(`runtimeVersion: ${runtimeVersion}`);
  deps.out(`変更ファイル数: ${changedFiles.length} (native 変更なし)`);
  deps.out(`EAS Update の利用枠: ${usage}`);
  if (options.dryRun) {
    deps.out("--dry-run のため、配信せずに終了します。");
    return;
  }

  deps.out("配信しています (数分かかります)…");
  const updates = publishOnce(deps, build, () =>
    publishUpdate(deps, mobileEnv, platform, options.message),
  );
  reportPublished(deps, build, platform, updates);
}

function publishOnce<T>(deps: CliDeps, build: BaseBuild, publish: () => T): T {
  try {
    return publish();
  } catch (error) {
    deps.err(
      `自動では再実行しません。配信が済んでいる可能性もあるので、再実行の前に Dashboard で確認してください: ${getUpdatesUrl(build)}`,
    );
    throw error;
  }
}

function reportPublished(
  deps: CliDeps,
  build: BaseBuild,
  platform: OtaPlatform,
  updates: PublishedUpdate[] | undefined,
): void {
  if (!updates || updates.length === 0) {
    throw new CliError(
      `eas update は成功で終わりましたが、結果を解釈できません。再実行せず Dashboard で確認してください: ${getUpdatesUrl(build)}`,
    );
  }
  for (const update of updates) {
    deps.out(`Update ID: ${update.id}`);
    deps.out(`Dashboard URL: ${getUpdatesUrl(build, update.group)}`);
  }
  const [update] = updates;
  if (
    updates.length !== 1 ||
    update?.platform !== platform ||
    update.runtimeVersion !== build.runtimeVersion
  ) {
    const actual = updates
      .map((item) => `${item.platform} / ${item.runtimeVersion}`)
      .join(", ");
    throw new CliError(
      `配信は実行されましたが、結果が期待と違います (期待: ${platform} / ${build.runtimeVersion}、結果: ${actual})。`,
    );
  }
  deps.out(
    `配信しました (${platform} / runtimeVersion ${update.runtimeVersion})。端末への反映は確認していません。`,
  );
}
