import { type Server, type ServerResponse, createServer } from "node:http";

import { CliError } from "../cliError";

const CODE_PATTERN = /^[A-Za-z0-9_-]{43}$/;

function respond(response: ServerResponse, status: number, text: string) {
  return new Promise<void>((resolve) => {
    response.writeHead(status, {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "no-store",
      "Referrer-Policy": "no-referrer",
      "X-Content-Type-Options": "nosniff",
      Connection: "close",
    });
    response.on("close", resolve);
    response.end(text);
  });
}

function listen(server: Server): Promise<number> {
  return new Promise((resolve, reject) => {
    server.once("error", () =>
      reject(new CliError("127.0.0.1 で待ち受けを開始できません")),
    );
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      if (address && typeof address === "object") resolve(address.port);
      else reject(new CliError("待ち受けポートを取得できません"));
    });
  });
}

/**
 * ブラウザからの戻りを 1 回だけ受け取る待ち受け。
 * state が合わない要求は 400 を返して待ち続ける (他のページに中断させない)。
 */
export async function startCallbackServer(state: string) {
  let receive: (code: string) => void = () => {};
  const received = new Promise<string>((resolve) => {
    receive = resolve;
  });

  const server = createServer((request, response) => {
    const url = new URL(request.url ?? "/", "http://127.0.0.1");
    if (request.method !== "GET" || url.pathname !== "/callback") {
      void respond(response, 404, "Not found");
      return;
    }
    const code = url.searchParams.get("code") ?? "";
    if (url.searchParams.get("state") !== state || !CODE_PATTERN.test(code)) {
      void respond(response, 400, "ログインの要求と一致しません。");
      return;
    }
    void respond(
      response,
      200,
      "許可を受け取りました。ターミナルに戻ってください。",
    ).then(() => receive(code));
  });
  const port = await listen(server);

  return {
    port,
    waitForCode(timeoutMs: number): Promise<string> {
      let timer: NodeJS.Timeout | undefined;
      const timeout = new Promise<never>((_, reject) => {
        timer = setTimeout(
          () =>
            reject(
              new CliError("時間内に許可されませんでした。やり直してください"),
            ),
          timeoutMs,
        );
      });
      return Promise.race([received, timeout]).finally(() =>
        clearTimeout(timer),
      );
    },
    close(): Promise<void> {
      return new Promise((resolve) => {
        server.close(() => resolve());
        server.closeAllConnections();
      });
    },
  };
}
