import { createHash } from "node:crypto";
import {
  chmod,
  mkdtemp,
  readFile,
  rm,
  stat,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { runCli } from "../cli";
import { startCallbackServer } from "./callbackServer";
import { loginWithBrowser } from "./login";
import { sessionFilePath } from "./sessionStore";

const API = "https://api.example.com";
const ADMIN = "https://admin.example.com";
const EMAIL = "admin@example.com";
const CODE = "c".repeat(43);
const TOKEN = "secret-session-token";

let home: string;
let output: string[];

beforeEach(async () => {
  home = await mkdtemp(path.join(tmpdir(), "actiko-cli-"));
  output = [];
});

afterEach(async () => {
  await rm(home, { recursive: true, force: true });
});

function json(body: unknown, status = 200, headers = {}) {
  return new Response(JSON.stringify(body), { status, headers });
}

/** PKCE と失効を再現する API。ブラウザ役は approve() で challenge を渡す */
function createApi() {
  let challenge = "";
  let active = false;
  const requests: { path: string; cookie: string | null; body: string }[] = [];
  const handler: typeof fetch = async (input, init) => {
    const { pathname, origin } = new URL(String(input));
    expect(origin).toBe(API);
    const body = typeof init?.body === "string" ? init.body : "";
    const cookie = new Headers(init?.headers).get("Cookie");
    requests.push({ path: pathname, cookie, body });
    const authenticated = active && cookie === `admin_session=${TOKEN}`;
    switch (pathname) {
      case "/admin/auth/cli-token": {
        const { code, codeVerifier } = JSON.parse(body);
        const actual = createHash("sha256")
          .update(codeVerifier)
          .digest("base64url");
        if (code !== CODE || actual !== challenge) {
          return json({ message: "invalid code" }, 401);
        }
        active = true;
        return json({ token: TOKEN, email: EMAIL, name: "", expiresAt: "" });
      }
      case "/admin/auth/session":
        return authenticated
          ? json({ email: EMAIL, name: "" })
          : json({ message: "unauthorized" }, 401);
      case "/admin/auth/logout":
        active = false;
        return json({ ok: true });
      default:
        return json({ message: "not found" }, 404);
    }
  };
  return {
    fetch: handler,
    requests,
    approve: (value: string) => {
      challenge = value;
    },
    expire: () => {
      active = false;
    },
  };
}

function createContext(
  api: { fetch: typeof fetch },
  openBrowser: (url: string) => void = () => {},
) {
  return {
    fetch: api.fetch,
    env: {
      HOME: home,
      XDG_CONFIG_HOME: path.join(home, "config"),
      ACTIKO_STG_API_URL: API,
      ACTIKO_STG_ADMIN_URL: ADMIN,
    } as Record<string, string | undefined>,
    openBrowser,
    repoRoot: home,
    cwd: home,
    run: () => {
      throw new Error("admin must not run external commands");
    },
    out: (line: string) => output.push(line),
    err: (line: string) => output.push(line),
  };
}

function callback(port: string | number, params: Record<string, string>) {
  return fetch(
    `http://127.0.0.1:${port}/callback?${new URLSearchParams(params)}`,
  );
}

function createLoggedInFlow() {
  const api = createApi();
  const statuses: number[] = [];
  const context = createContext(api, async (value) => {
    const url = new URL(value);
    expect(url.origin + url.pathname).toBe(`${ADMIN}/cli-login`);
    const port = url.searchParams.get("port") ?? "";
    const state = url.searchParams.get("state") ?? "";
    api.approve(url.searchParams.get("code_challenge") ?? "");
    // state の違う要求では完了しない
    statuses.push((await callback(port, { code: CODE, state: "x" })).status);
    statuses.push((await callback(port, { code: CODE, state })).status);
  });
  return { api, context, statuses, file: sessionFilePath("stg", context.env) };
}

describe("browser login", () => {
  it("exchanges the approved code, then whoami and logout use the session", async () => {
    const { api, context, statuses, file } = createLoggedInFlow();

    expect(await runCli(["admin", "login", "--env", "stg"], context)).toBe(0);
    expect(statuses).toEqual([400, 200]);
    expect(await runCli(["admin", "whoami", "--env", "stg"], context)).toBe(0);
    expect(output.at(-1)).toBe(EMAIL);

    const saved = await readFile(file, "utf8");
    expect(await runCli(["admin", "logout", "--env", "stg"], context)).toBe(0);
    expect(api.requests.at(-1)).toMatchObject({
      path: "/admin/auth/logout",
      cookie: `admin_session=${TOKEN}`,
    });
    await expect(stat(file)).rejects.toThrow();

    // 失効したトークンを書き戻しても使えない
    await writeFile(file, saved);
    expect(await runCli(["admin", "whoami", "--env", "stg"], context)).toBe(3);

    expect(output.join("\n")).not.toContain(TOKEN);
    expect(output.join("\n")).not.toContain(CODE);
  });

  it.skipIf(process.platform === "win32")(
    "replaces a loose file with a 0600 one outside the repository",
    async () => {
      const { context, file } = createLoggedInFlow();
      await runCli(["admin", "login", "--env", "stg"], context);
      await chmod(file, 0o644);
      const second = createLoggedInFlow();
      await runCli(["admin", "login", "--env", "stg"], second.context);

      expect((await stat(file)).mode & 0o777).toBe(0o600);
      expect((await stat(path.dirname(file))).mode & 0o777).toBe(0o700);
      expect(path.relative(process.cwd(), file).startsWith("..")).toBe(true);
    },
  );

  it("ignores a relative XDG_CONFIG_HOME", () => {
    const file = sessionFilePath("stg", { HOME: home, XDG_CONFIG_HOME: "." });
    expect(path.dirname(file).startsWith(home)).toBe(true);
  });

  it("saves nothing when the exchange is rejected", async () => {
    const { api, context, file } = createLoggedInFlow();
    api.approve = () => {};

    expect(await runCli(["admin", "login", "--env", "stg"], context)).toBe(1);
    await expect(stat(file)).rejects.toThrow();
    expect(output.join("\n")).not.toContain(CODE);
  });

  it("gives up and closes the listener when nobody approves", async () => {
    let port = "";
    const context = createContext(createApi(), (value) => {
      port = new URL(value).searchParams.get("port") ?? "";
    });
    await expect(
      loginWithBrowser(context, { apiUrl: API, adminAppUrl: ADMIN }, 20),
    ).rejects.toThrow("時間内に許可されませんでした");
    await expect(callback(port, {})).rejects.toThrow();
  });
});

describe("callback server", () => {
  it("accepts only GET /callback with the state and a well-formed code", async () => {
    const server = await startCallbackServer("state");
    try {
      const base = `http://127.0.0.1:${server.port}`;
      expect((await fetch(`${base}/`)).status).toBe(404);
      expect((await fetch(`${base}/callback`, { method: "POST" })).status).toBe(
        404,
      );
      expect((await callback(server.port, { state: "state" })).status).toBe(
        400,
      );
      expect(
        (await callback(server.port, { state: "state", code: "<b>" })).status,
      ).toBe(400);

      const waiting = server.waitForCode(5_000);
      await callback(server.port, { state: "state", code: CODE });
      await expect(waiting).resolves.toBe(CODE);
    } finally {
      await server.close();
    }
  });
});

describe("local login", () => {
  it("uses dev-login and keeps the cookie value out of the output", async () => {
    const devLogin = vi.fn<typeof fetch>(async () =>
      json({ email: "dev@localhost", name: "Dev Admin" }, 200, {
        "Set-Cookie": `admin_session=${TOKEN}; Path=/admin; HttpOnly`,
      }),
    );
    const context = createContext({ fetch: devLogin });
    context.env.ACTIKO_LOCAL_API_URL = "http://localhost:3999";

    expect(await runCli(["admin", "login", "--env", "local"], context)).toBe(0);
    expect(String(devLogin.mock.calls[0][0])).toBe(
      "http://localhost:3999/admin/auth/dev-login",
    );
    const file = sessionFilePath("local", context.env);
    expect(JSON.parse(await readFile(file, "utf8")).token).toBe(TOKEN);
    expect(output.join("\n")).not.toContain(TOKEN);
  });
});

describe("arguments and failures", () => {
  it.each([
    ["no command", []],
    ["unknown group", ["unknown"]],
    ["unknown admin command", ["admin", "unknown", "--env", "stg"]],
    ["missing --env on login", ["admin", "login"]],
    ["missing --env on whoami", ["admin", "whoami"]],
    ["missing --env on logout", ["admin", "logout"]],
    ["--env without a value", ["admin", "login", "--env"]],
    ["unknown environment", ["admin", "login", "--env", "prod"]],
    ["unknown option", ["admin", "login", "--env", "stg", "--force"]],
  ])("prints usage and exits 2 with %s", async (_, argv) => {
    const request = vi.fn<typeof fetch>();
    const openBrowser = vi.fn();
    const code = await runCli(
      argv,
      createContext({ fetch: request }, openBrowser),
    );
    expect(code).toBe(2);
    expect(output.join("\n")).toContain("使い方:");
    expect(request).not.toHaveBeenCalled();
    expect(openBrowser).not.toHaveBeenCalled();
  });

  it("requires the URLs of deployed environments, over https", async () => {
    const context = createContext(createApi());
    context.env.ACTIKO_STG_ADMIN_URL = undefined;
    expect(await runCli(["admin", "login", "--env", "stg"], context)).toBe(1);
    expect(output.at(-1)).toContain("ACTIKO_STG_ADMIN_URL");

    context.env.ACTIKO_STG_API_URL = "http://api.example.com";
    expect(await runCli(["admin", "login", "--env", "stg"], context)).toBe(1);
    expect(output.at(-1)).toContain("https");
  });

  it("exits 3 without a session", async () => {
    const context = createContext(createApi());
    expect(await runCli(["admin", "whoami", "--env", "stg"], context)).toBe(3);
    expect(output.at(-1)).toContain("admin login --env stg");
  });

  it("exits 3 with a login hint when the session has expired", async () => {
    const { api, context } = createLoggedInFlow();
    await runCli(["admin", "login", "--env", "stg"], context);
    api.expire();
    expect(await runCli(["admin", "whoami", "--env", "stg"], context)).toBe(3);
    expect(output.at(-1)).toContain("admin login --env stg");
  });

  it("does not send a saved token to a different API", async () => {
    const { context } = createLoggedInFlow();
    await runCli(["admin", "login", "--env", "stg"], context);
    const request = vi.fn<typeof fetch>();
    const code = await runCli(["admin", "whoami", "--env", "stg"], {
      ...context,
      fetch: request,
      env: { ...context.env, ACTIKO_STG_API_URL: "https://other.example.com" },
    });
    expect(code).toBe(3);
    expect(request).not.toHaveBeenCalled();
  });

  it("keeps the session file when the server cannot revoke it", async () => {
    const { context, file } = createLoggedInFlow();
    await runCli(["admin", "login", "--env", "stg"], context);
    const code = await runCli(["admin", "logout", "--env", "stg"], {
      ...context,
      fetch: async () => {
        throw new TypeError(`invalid header: admin_session=${TOKEN}`);
      },
    });
    expect(code).toBe(1);
    expect((await stat(file)).isFile()).toBe(true);
    expect(output.join("\n")).not.toContain(TOKEN);
  });
});
