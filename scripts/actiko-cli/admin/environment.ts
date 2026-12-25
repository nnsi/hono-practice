import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { CliError, UsageError } from "../cliError";
import type { CliContext } from "../context";

const ENVIRONMENTS = ["local", "stg", "production"] as const;
export type AdminEnvironment = (typeof ENVIRONMENTS)[number];

const DEFAULT_LOCAL_API_PORT = "3456";
const BACKEND_ENV_FILE = fileURLToPath(
  new URL("../../../apps/backend/.env", import.meta.url),
);

export function parseEnvironment(value: string | undefined): AdminEnvironment {
  if (!value) {
    throw new UsageError(
      `--env を指定してください (${ENVIRONMENTS.join(" / ")})`,
    );
  }
  const environment = ENVIRONMENTS.find((name) => name === value);
  if (!environment) {
    throw new UsageError(
      `--env は ${ENVIRONMENTS.join(" / ")} のいずれかです: ${value}`,
    );
  }
  return environment;
}

function parseUrl(name: string, value: string): string {
  const url = URL.canParse(value) ? new URL(value) : undefined;
  const isLoopback =
    url?.hostname === "localhost" || url?.hostname === "127.0.0.1";
  // セッションを平文で送らないため、http は自分の端末に限る
  if (
    !url ||
    !(url.protocol === "https:" || (url.protocol === "http:" && isLoopback))
  ) {
    throw new CliError(`${name} は https の URL で指定してください`);
  }
  return url.origin;
}

function readLocalApiPort(): string {
  try {
    const text = readFileSync(BACKEND_ENV_FILE, "utf8");
    return /^API_PORT=(\d+)\s*$/m.exec(text)?.[1] ?? DEFAULT_LOCAL_API_PORT;
  } catch {
    return DEFAULT_LOCAL_API_PORT;
  }
}

function requireUrl(name: string, env: CliContext["env"]): string {
  const value = env[name];
  if (!value) {
    throw new CliError(
      `環境変数 ${name} を設定してください (docs/ops/actiko-cli.md を参照)`,
    );
  }
  return parseUrl(name, value);
}

export function resolveApiUrl(
  environment: AdminEnvironment,
  env: CliContext["env"],
): string {
  if (environment === "local" && !env.ACTIKO_LOCAL_API_URL) {
    return `http://localhost:${readLocalApiPort()}`;
  }
  return requireUrl(`ACTIKO_${environment.toUpperCase()}_API_URL`, env);
}

export function resolveAdminAppUrl(
  environment: Exclude<AdminEnvironment, "local">,
  env: CliContext["env"],
): string {
  return requireUrl(`ACTIKO_${environment.toUpperCase()}_ADMIN_URL`, env);
}
