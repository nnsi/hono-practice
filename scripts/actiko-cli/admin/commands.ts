import { parseArgs } from "node:util";

import { z } from "zod";

import { CliError, UsageError } from "../errors";
import type { AdminDeps } from "../types";
import { createAdminApiClient, loginRequiredError } from "./apiClient";
import {
  type AdminEnvironment,
  parseEnvironment,
  resolveAdminAppUrl,
  resolveApiUrl,
} from "./environment";
import { loginWithBrowser, loginWithDevBypass } from "./login";
import {
  deleteSession,
  loadSession,
  saveSession,
  sessionFilePath,
} from "./sessionStore";

export const ADMIN_USAGE = `使い方:
  pnpm actiko admin login  --env <local|stg|production>  管理者としてログインする
  pnpm actiko admin whoami --env <local|stg|production>  ログイン中の管理者を表示する
  pnpm actiko admin logout --env <local|stg|production>  セッションを失効させて削除する

--env は省略できません。接続先の設定は docs/ops/actiko-cli.md を参照してください。`;

async function login(
  environment: AdminEnvironment,
  deps: AdminDeps,
): Promise<void> {
  const apiUrl = resolveApiUrl(environment, deps);
  const { token, email } =
    environment === "local"
      ? await loginWithDevBypass(deps, apiUrl)
      : await loginWithBrowser(deps, {
          apiUrl,
          adminAppUrl: resolveAdminAppUrl(environment, deps.env),
        });
  await saveSession(sessionFilePath(environment, deps.env), {
    apiUrl,
    token,
  });
  deps.out(`${environment} に ${email} としてログインしました`);
}

/** 保存済みのセッションで API を呼ぶ。未ログインなら再ログインを案内する */
export async function requireAdminApiClient(
  environment: AdminEnvironment,
  deps: AdminDeps,
) {
  const session = await loadSession(sessionFilePath(environment, deps.env));
  if (!session) {
    throw loginRequiredError(environment, "ログインしていません");
  }
  if (session.apiUrl !== resolveApiUrl(environment, deps)) {
    throw loginRequiredError(
      environment,
      `保存済みのセッションは別の接続先 (${session.apiUrl}) のものです`,
    );
  }
  return createAdminApiClient(deps, environment, session);
}

async function whoami(
  environment: AdminEnvironment,
  deps: AdminDeps,
): Promise<void> {
  const client = await requireAdminApiClient(environment, deps);
  const { email } = await client.request(
    "/admin/auth/session",
    z.object({ email: z.string() }),
  );
  deps.out(email);
}

async function logout(
  environment: AdminEnvironment,
  deps: AdminDeps,
): Promise<void> {
  const client = await requireAdminApiClient(environment, deps);
  // 失効に失敗したらファイルを残し、もう一度 logout できるようにする
  await client.request(
    "/admin/auth/logout",
    z.object({ ok: z.literal(true) }),
    {
      method: "POST",
    },
  );
  await deleteSession(sessionFilePath(environment, deps.env));
  deps.out(`${environment} からログアウトしました`);
}

const COMMANDS = new Map([
  ["login", login],
  ["whoami", whoami],
  ["logout", logout],
]);

function parseCommandLine(argv: string[]) {
  try {
    return parseArgs({
      args: argv,
      options: { env: { type: "string" } },
      allowPositionals: true,
    });
  } catch {
    throw new UsageError("引数が正しくありません");
  }
}

export async function runAdmin(argv: string[], deps: AdminDeps): Promise<void> {
  const { values, positionals } = parseCommandLine(argv);
  const [name = "", ...extra] = positionals;
  const command = COMMANDS.get(name);
  if (!command || extra.length > 0) {
    throw new UsageError(`不明なコマンドです: admin ${positionals.join(" ")}`);
  }
  const environment = parseEnvironment(values.env);
  try {
    await command(environment, deps);
  } catch (error) {
    if (error instanceof CliError || error instanceof UsageError) throw error;
    // 想定外のエラーの本文には要求の内容が混じりうるため、種類だけを出す
    const name = error instanceof Error ? error.name : "unknown";
    throw new CliError(`予期しないエラーで終了しました (${name})`);
  }
}
