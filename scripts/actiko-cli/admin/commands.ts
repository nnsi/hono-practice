import { parseArgs } from "node:util";

import { z } from "zod";

import { UsageError } from "../cliError";
import type { CliContext } from "../context";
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

export const ADMIN_USAGE = `  admin login  --env <local|stg|production>  管理者としてログインする
  admin whoami --env <local|stg|production>  ログイン中の管理者を表示する
  admin logout --env <local|stg|production>  セッションを失効させて削除する

--env は省略できません。接続先の設定は docs/ops/actiko-cli.md を参照してください。`;

async function login(
  environment: AdminEnvironment,
  context: CliContext,
): Promise<void> {
  const apiUrl = resolveApiUrl(environment, context.env);
  const { token, email } =
    environment === "local"
      ? await loginWithDevBypass(context, apiUrl)
      : await loginWithBrowser(context, {
          apiUrl,
          adminAppUrl: resolveAdminAppUrl(environment, context.env),
        });
  await saveSession(sessionFilePath(environment, context.env), {
    apiUrl,
    token,
  });
  context.stdout(`${environment} に ${email} としてログインしました`);
}

/** 保存済みのセッションで API を呼ぶ。未ログインなら再ログインを案内する */
export async function requireAdminApiClient(
  environment: AdminEnvironment,
  context: CliContext,
) {
  const session = await loadSession(sessionFilePath(environment, context.env));
  if (!session) {
    throw loginRequiredError(environment, "ログインしていません");
  }
  if (session.apiUrl !== resolveApiUrl(environment, context.env)) {
    throw loginRequiredError(
      environment,
      `保存済みのセッションは別の接続先 (${session.apiUrl}) のものです`,
    );
  }
  return createAdminApiClient(context, environment, session);
}

async function whoami(
  environment: AdminEnvironment,
  context: CliContext,
): Promise<void> {
  const client = await requireAdminApiClient(environment, context);
  const { email } = await client.request(
    "/admin/auth/session",
    z.object({ email: z.string() }),
  );
  context.stdout(email);
}

async function logout(
  environment: AdminEnvironment,
  context: CliContext,
): Promise<void> {
  const client = await requireAdminApiClient(environment, context);
  // 失効に失敗したらファイルを残し、もう一度 logout できるようにする
  await client.request(
    "/admin/auth/logout",
    z.object({ ok: z.literal(true) }),
    {
      method: "POST",
    },
  );
  await deleteSession(sessionFilePath(environment, context.env));
  context.stdout(`${environment} からログアウトしました`);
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

export async function runAdminCommand(
  argv: string[],
  context: CliContext,
): Promise<void> {
  const { values, positionals } = parseCommandLine(argv);
  const [name = "", ...extra] = positionals;
  const command = COMMANDS.get(name);
  if (!command || extra.length > 0) {
    throw new UsageError(`不明なコマンドです: admin ${positionals.join(" ")}`);
  }
  await command(parseEnvironment(values.env), context);
}
