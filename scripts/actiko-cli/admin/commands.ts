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
import { type ReadCommand, parseReadCommand } from "./readCommands";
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

  pnpm actiko admin dashboard                            利用状況とエラー件数を表示する
  pnpm actiko admin users list [--limit <1-100>] [--offset <0-10000>]
  pnpm actiko admin users show <id>                      サブスクリプションと履歴も表示する
  pnpm actiko admin contacts list [--limit <1-100>] [--offset <0-10000>]
  pnpm actiko admin contacts show <id>
  pnpm actiko admin errors client <web|ios|android>      直近 24 時間のクライアントエラー
  pnpm actiko admin errors api <5xx|400>                 直近 24 時間の API エラー

参照系 (dashboard / users / contacts / errors) にも --env が必要です。--json を付けると
API の応答を JSON で出します。パイプに渡すときは pnpm --silent actiko ... で実行してください。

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

async function read(
  command: ReadCommand,
  environment: AdminEnvironment,
  deps: AdminDeps,
  json: boolean,
): Promise<void> {
  const client = await requireAdminApiClient(environment, deps);
  const body = await client.request(command.path, z.unknown());
  const { lines, hint } = command.view(body);
  if (json) {
    deps.out(JSON.stringify(body, null, 2));
    return;
  }
  for (const line of lines) deps.out(line);
  if (hint) deps.err(hint);
}

const SESSION_COMMANDS = new Map([
  ["login", login],
  ["whoami", whoami],
  ["logout", logout],
]);

function parseCommandLine(argv: string[]) {
  try {
    return parseArgs({
      args: argv,
      options: {
        env: { type: "string" },
        json: { type: "boolean" },
        limit: { type: "string" },
        offset: { type: "string" },
      },
      allowPositionals: true,
    });
  } catch {
    throw new UsageError("引数が正しくありません");
  }
}

type CommandLine = ReturnType<typeof parseCommandLine>;

function resolveCommand({ values, positionals }: CommandLine) {
  const { json, limit, offset } = values;
  const sessionCommand = SESSION_COMMANDS.get(positionals.join(" "));
  if (sessionCommand) {
    if (json || limit !== undefined || offset !== undefined) {
      throw new UsageError(
        `admin ${positionals[0]} に指定できるのは --env だけです`,
      );
    }
    return sessionCommand;
  }
  const readCommand = parseReadCommand(positionals, { limit, offset });
  if (!readCommand) {
    throw new UsageError(`不明なコマンドです: admin ${positionals.join(" ")}`);
  }
  return (environment: AdminEnvironment, deps: AdminDeps) =>
    read(readCommand, environment, deps, json ?? false);
}

export async function runAdmin(argv: string[], deps: AdminDeps): Promise<void> {
  const commandLine = parseCommandLine(argv);
  const command = resolveCommand(commandLine);
  const environment = parseEnvironment(commandLine.values.env);
  try {
    await command(environment, deps);
  } catch (error) {
    if (error instanceof CliError || error instanceof UsageError) throw error;
    // 想定外のエラーの本文には要求の内容が混じりうるため、種類だけを出す
    const name = error instanceof Error ? error.name : "unknown";
    throw new CliError(`予期しないエラーで終了しました (${name})`);
  }
}
