import type { z } from "zod";

import { CliError, RequestRejectedError } from "../errors";
import type { AdminDeps } from "../types";
import { type AdminEnvironment, resolveApiUrl } from "./environment";
import {
  type StoredSession,
  loadSession,
  sessionFilePath,
} from "./sessionStore";

const EXIT_UNAUTHENTICATED = 3;
const REQUEST_TIMEOUT_MS = 30_000;

export function loginRequiredError(
  environment: AdminEnvironment,
  reason: string,
): CliError {
  return new RequestRejectedError(
    `${reason}。pnpm actiko admin login --env ${environment} でログインしてください`,
    EXIT_UNAUTHENTICATED,
  );
}

type RequestOptions = {
  method?: "GET" | "POST" | "PUT" | "DELETE";
  json?: unknown;
};

/** 接続の失敗を CliError にする。fetch のエラー本文は header の値を含みうるので出さない */
export async function sendRequest(
  deps: Pick<AdminDeps, "fetch">,
  apiUrl: string,
  path: string,
  options: RequestOptions & { headers?: Record<string, string> } = {},
): Promise<Response> {
  const { method = "GET", json, headers } = options;
  try {
    return await deps.fetch(new URL(path, apiUrl), {
      method,
      headers: {
        ...headers,
        ...(json === undefined ? {} : { "Content-Type": "application/json" }),
      },
      body: json === undefined ? undefined : JSON.stringify(json),
      redirect: "error",
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  } catch {
    throw new CliError(`API に接続できません: ${apiUrl}`);
  }
}

export function parseBody<T>(body: unknown, schema: z.ZodType<T>): T {
  const parsed = schema.safeParse(body);
  if (!parsed.success) throw new CliError("API の応答の形式が想定と違います");
  return parsed.data;
}

export async function readJson<T>(
  response: Response,
  schema: z.ZodType<T>,
): Promise<T> {
  return parseBody(await response.json().catch(() => undefined), schema);
}

export async function apiError(response: Response): Promise<CliError> {
  const body: unknown = await response.json().catch(() => undefined);
  const message =
    typeof body === "object" &&
    body !== null &&
    "message" in body &&
    typeof body.message === "string"
      ? `: ${body.message}`
      : "";
  // 5xx は処理の途中で失敗した可能性があるため、断られたとはみなさない
  const ErrorType = response.status < 500 ? RequestRejectedError : CliError;
  return new ErrorType(`API エラー (${response.status})${message}`);
}

/** 管理者セッションつきの API 呼び出し。admin のコマンドはこれを使う */
export function createAdminApiClient(
  deps: Pick<AdminDeps, "fetch">,
  environment: AdminEnvironment,
  session: StoredSession,
) {
  return {
    async request<T>(
      path: `/admin/${string}`,
      schema: z.ZodType<T>,
      options: RequestOptions = {},
    ): Promise<T> {
      const response = await sendRequest(deps, session.apiUrl, path, {
        ...options,
        headers: { Cookie: `admin_session=${session.token}` },
      });
      if (response.status === 401) {
        throw loginRequiredError(environment, "セッションが無効か期限切れです");
      }
      if (!response.ok) throw await apiError(response);
      return readJson(response, schema);
    },
  };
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
