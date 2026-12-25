import { encodeBase64Url } from "./adminOpaqueToken";

export const ADMIN_CLI_CODE_TTL_MS = 60 * 1000;

/** PKCE (RFC 7636) の S256 */
export async function createCodeChallenge(
  codeVerifier: string,
): Promise<string> {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(codeVerifier),
  );
  return encodeBase64Url(new Uint8Array(digest));
}
