export type CliLoginRequest = {
  port: number;
  state: string;
  codeChallenge: string;
};

const BASE64URL_32_BYTES = /^[A-Za-z0-9_-]{43}$/;

function parsePort(value: string | undefined): number | null {
  if (!value || !/^\d{1,5}$/.test(value)) return null;
  const port = Number(value);
  return port >= 1024 && port <= 65535 ? port : null;
}

export function parseCliLoginRequest(search: {
  port?: string;
  state?: string;
  code_challenge?: string;
}): CliLoginRequest | null {
  const port = parsePort(search.port);
  const { state, code_challenge: codeChallenge } = search;
  if (port === null) return null;
  if (!state || !BASE64URL_32_BYTES.test(state)) return null;
  if (!codeChallenge || !BASE64URL_32_BYTES.test(codeChallenge)) return null;
  return { port, state, codeChallenge };
}

// 戻り先のホストは固定する。URL から受け取るのは検証済みの port だけ
export function buildCliCallbackUrl(
  request: CliLoginRequest,
  code: string,
): string {
  const params = new URLSearchParams({ code, state: request.state });
  return `http://127.0.0.1:${request.port}/callback?${params}`;
}

export function redirectToCli(url: string): void {
  window.location.assign(url);
}
