import { createHash, randomBytes } from "node:crypto";

import { z } from "zod";

import { CliError } from "../cliError";
import type { CliContext } from "../context";
import { apiError, readJson, sendRequest } from "./apiClient";
import { startCallbackServer } from "./callbackServer";
import { sessionTokenSchema } from "./sessionStore";

const APPROVAL_TIMEOUT_MS = 5 * 60 * 1000;

type LoginResult = { token: string; email: string };

const identitySchema = z.object({ email: z.string() });
const cliTokenSchema = identitySchema.extend({ token: sessionTokenSchema });

export async function loginWithBrowser(
  context: CliContext,
  urls: { apiUrl: string; adminAppUrl: string },
  timeoutMs = APPROVAL_TIMEOUT_MS,
): Promise<LoginResult> {
  const codeVerifier = randomBytes(32).toString("base64url");
  const state = randomBytes(32).toString("base64url");
  const server = await startCallbackServer(state);
  try {
    const url = new URL("/cli-login", urls.adminAppUrl);
    url.search = new URLSearchParams({
      port: String(server.port),
      state,
      code_challenge: createHash("sha256")
        .update(codeVerifier)
        .digest("base64url"),
    }).toString();
    context.stdout(
      "ブラウザで許可してください。開かないときは次の URL を開きます:",
    );
    context.stdout(url.toString());
    context.openBrowser(url.toString());

    const code = await server.waitForCode(timeoutMs);
    const response = await sendRequest(
      context,
      urls.apiUrl,
      "/admin/auth/cli-token",
      { method: "POST", json: { code, codeVerifier } },
    );
    if (response.status === 401) {
      throw new CliError(
        "許可のコードが無効か期限切れです。admin login をやり直してください",
      );
    }
    if (!response.ok) throw await apiError(response);
    return await readJson(response, cliTokenSchema);
  } finally {
    await server.close();
  }
}

/** backend が development のときだけ使える dev-login。トークンは cookie で返る */
export async function loginWithDevBypass(
  context: CliContext,
  apiUrl: string,
): Promise<LoginResult> {
  const response = await sendRequest(context, apiUrl, "/admin/auth/dev-login", {
    method: "POST",
  });
  if (!response.ok) throw await apiError(response);
  const token = response.headers
    .getSetCookie()
    .map((cookie) => /^admin_session=([^;]*)/.exec(cookie)?.[1])
    .find((value) => sessionTokenSchema.safeParse(value).success);
  if (!token) throw new CliError("API の応答にセッションがありません");
  const { email } = await readJson(response, identitySchema);
  return { token, email };
}
