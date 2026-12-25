import fs from "node:fs";
import path from "node:path";
import { parseEnv } from "node:util";

import { CliError } from "../errors";
import type { CliDeps } from "../types";
import { findMainWorktree } from "./git";

const ENV_FILE = "apps/mobile/.env";

export type MobileEnv = {
  /** 子プロセスへ渡す環境変数。ファイルの値が親プロセスの値より優先される */
  childEnv: NodeJS.ProcessEnv;
  easOwner: string;
  easProjectId: string;
  /** 子プロセスの出力を表示する前に、環境変数の値を伏せる */
  redact: (text: string) => string;
};

export function loadMobileEnv(
  deps: CliDeps,
  explicitPath: string | undefined,
): MobileEnv {
  const file = resolveEnvFile(deps, explicitPath);
  let values: NodeJS.Dict<string>;
  try {
    values = parseEnv(fs.readFileSync(file, "utf8"));
  } catch {
    throw new CliError(`環境変数ファイルを読めません: ${file}`);
  }

  const required = (name: string) => {
    const value = values[name]?.trim();
    if (!value) throw new CliError(`${name} が ${file} にありません。`);
    return value;
  };

  return {
    // eas 自身と同じく Expo の .env 自動読み込みを止め、指定したファイルだけを使う
    childEnv: { ...deps.env, ...values, EXPO_NO_DOTENV: "1" },
    easOwner: required("EAS_OWNER"),
    easProjectId: required("EAS_PROJECT_ID"),
    redact: createRedactor([
      ...Object.values(values),
      ...Object.entries(deps.env)
        .filter(([name]) => /^(EXPO|EAS)_|TOKEN|SECRET|PASSWORD|KEY/.test(name))
        .map(([, value]) => value),
    ]),
  };
}

function resolveEnvFile(deps: CliDeps, explicitPath: string | undefined) {
  if (explicitPath !== undefined) {
    const file = path.resolve(deps.cwd, explicitPath);
    if (!fs.existsSync(file)) {
      throw new CliError(`--env-file のファイルがありません: ${file}`);
    }
    return file;
  }
  const local = path.join(deps.repoRoot, ENV_FILE);
  if (fs.existsSync(local)) return local;
  const shared = path.join(findMainWorktree(deps), ENV_FILE);
  if (fs.existsSync(shared)) return shared;
  throw new CliError(
    `${ENV_FILE} がありません (確認した場所: ${local}, ${shared})。--env-file で指定できます。`,
  );
}

function createRedactor(values: (string | undefined)[]) {
  const secrets = [...new Set(values)]
    // 1〜3 文字の値 ("1" や "ios" など) まで伏せると出力が読めなくなる
    .filter((value): value is string => (value?.trim().length ?? 0) >= 4)
    // 他の値を含む長い値を先に置き換え、一部だけが残るのを防ぐ
    .sort((a, b) => b.length - a.length);
  return (text: string) =>
    secrets.reduce((result, secret) => result.replaceAll(secret, "***"), text);
}
