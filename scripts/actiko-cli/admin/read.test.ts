import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { runCli } from "../cli";
import { formatDateTime } from "./format";
import { saveSession, sessionFilePath } from "./sessionStore";

const API = "https://api.example.com";
const TOKEN = "secret-session-token";
const ID = "0190a0a0-0000-7000-8000-000000000001";
const CREATED_AT = "2026-01-02T03:04:05.000Z";

const USER = {
  id: ID,
  loginId: "alice@example.com",
  name: "ありす",
  createdAt: CREATED_AT,
};
const CONTACT = {
  id: ID,
  email: "bob@example.com",
  category: "bug",
  body: "1行目\n2行目",
  ipAddress: "192.0.2.1",
  userId: null,
  createdAt: CREATED_AT,
};
const DASHBOARD = {
  totalUsers: 101,
  totalContacts: 102,
  recentActionCount: 103,
  premiumUsers: 104,
  apm: {
    totalRequests: 1247,
    errorCount: 3,
    errorRate: 0.24,
    badRequestCount: 5,
    avgResponseTimeMs: 42.8,
  },
  clientErrors: { web: 12, ios: 13, android: 14 },
};
const USER_DETAIL = {
  user: USER,
  subscription: {
    plan: "premium",
    status: "active",
    paymentProvider: "admin_manual",
    currentPeriodStart: "2026-01-10T12:00:00.000Z",
    currentPeriodEnd: null,
    // 画面に出していない項目
    priceCurrency: "JPY",
  },
  subscriptionHistory: [
    {
      id: ID,
      eventType: "renewed",
      plan: "premium",
      status: "trial",
      source: "revenuecat",
      createdAt: CREATED_AT,
    },
  ],
};
const CLIENT_ERRORS = [
  {
    timestamp: "2026-01-02 03:04:05",
    errorType: "component_error",
    message: "boom",
    platform: "ios",
    screen: "/goals",
  },
];
const API_ERRORS = [
  {
    timestamp: "2026-01-02 03:04:05",
    method: "POST",
    path: "/users/v2/sync",
    status: 500,
    error: "db down",
    durationMs: 120,
  },
];

let home: string;
let stdout: string[];
let stderr: string[];

beforeEach(async () => {
  home = await mkdtemp(path.join(tmpdir(), "actiko-cli-"));
  stdout = [];
  stderr = [];
});

afterEach(async () => {
  await rm(home, { recursive: true, force: true });
});

function respond(body: unknown, status = 200) {
  return vi.fn<typeof fetch>(
    async () => new Response(JSON.stringify(body), { status }),
  );
}

/** ログイン済みの状態で admin のコマンドを実行する */
async function run(request: typeof fetch, args: string[]) {
  const env = {
    HOME: home,
    XDG_CONFIG_HOME: path.join(home, "config"),
    APPDATA: path.join(home, "config"),
    ACTIKO_STG_API_URL: API,
  };
  await saveSession(sessionFilePath("stg", env), { apiUrl: API, token: TOKEN });
  return runCli(["admin", ...args], {
    fetch: request,
    env,
    repoRoot: home,
    cwd: home,
    openBrowser: () => {},
    run: () => {
      throw new Error("admin must not run external commands");
    },
    out: (line) => stdout.push(line),
    err: (line) => stderr.push(line),
  });
}

const COMMANDS: [string, string, unknown, string[]][] = [
  [
    "dashboard",
    "/admin/dashboard",
    DASHBOARD,
    ["101", "102", "103", "104", "1247", "0.24%", "42.8 ms", "12", "13", "14"],
  ],
  [
    "users list",
    "/admin/users?limit=20&offset=0",
    { items: [USER], total: 1 },
    [ID, "alice@example.com", "ありす", formatDateTime(CREATED_AT), "全 1 件"],
  ],
  [
    `users show ${ID}`,
    `/admin/users/${ID}`,
    USER_DETAIL,
    [
      "alice@example.com",
      "premium",
      "active",
      "手動付与",
      "期間: 2026/01/1",
      "renewed",
      "trial",
      "revenuecat",
    ],
  ],
  [
    "contacts list",
    "/admin/contacts?limit=20&offset=0",
    { items: [CONTACT], total: 1 },
    [ID, "bob@example.com", "bug", "1行目 2行目", "全 1 件"],
  ],
  [
    `contacts show ${ID}`,
    `/admin/contacts/${ID}`,
    CONTACT,
    ["bob@example.com", "bug", "192.0.2.1", "未ログイン", "1行目\n2行目"],
  ],
  ...["web", "ios", "android"].map(
    (platform): [string, string, unknown, string[]] => [
      `errors client ${platform}`,
      `/admin/client-errors/${platform}`,
      CLIENT_ERRORS,
      ["component_error", "boom", "/goals"],
    ],
  ),
  ...["5xx", "400"].map((kind): [string, string, unknown, string[]] => [
    `errors api ${kind}`,
    `/admin/api-errors/${kind}`,
    API_ERRORS,
    ["500", "POST /users/v2/sync", "db down", "120ms"],
  ]),
];

describe("read commands", () => {
  it.each(
    COMMANDS,
  )("%s calls its API and shows the result", async (command, apiPath, body, expected) => {
    const request = respond(body);
    const code = await run(request, [...command.split(" "), "--env", "stg"]);

    expect(code).toBe(0);
    expect(request).toHaveBeenCalledTimes(1);
    const [url, init] = request.mock.calls[0];
    expect(String(url)).toBe(`${API}${apiPath}`);
    expect(init?.method).toBe("GET");
    expect(new Headers(init?.headers).get("Cookie")).toBe(
      `admin_session=${TOKEN}`,
    );
    for (const text of expected) expect(stdout.join("\n")).toContain(text);
    expect(stderr).toEqual([]);
  });

  it.each(
    COMMANDS,
  )("%s --json prints only the untouched response", async (command, _, body) => {
    const args = [...command.split(" "), "--env", "stg", "--json"];
    expect(await run(respond(body), args)).toBe(0);
    expect(JSON.parse(stdout.join("\n"))).toEqual(body);
  });

  it("shows empty results", async () => {
    await run(respond([]), ["errors", "api", "5xx", "--env", "stg"]);
    expect(stdout).toEqual(["直近24時間のエラーはありません"]);

    stdout = [];
    const detail = { user: USER, subscription: null, subscriptionHistory: [] };
    await run(respond(detail), ["users", "show", ID, "--env", "stg"]);
    expect(stdout.filter((line) => line === "  なし")).toHaveLength(2);
  });

  it("reads timestamps without an offset as UTC", () => {
    expect(formatDateTime("2026-01-02 03:04:05")).toBe(
      formatDateTime("2026-01-02T03:04:05Z"),
    );
  });

  it("removes terminal control characters sent by users", async () => {
    const body = "\u001b]0;title\u0007a\u009b2J\rb\u202ec\nd";
    const contact = { ...CONTACT, body, email: "x\u001b[2J@example.com" };
    await run(respond(contact), ["contacts", "show", ID, "--env", "stg"]);
    const shown = stdout.join("\n");
    expect(shown).not.toMatch(/(?!\n)\p{Cc}|\u202e/u);
    expect(shown).toContain("bc\nd");
  });
});

describe("pagination", () => {
  it.each([
    "users",
    "contacts",
  ])("%s list passes --limit and --offset and points to the next page", async (resource) => {
    const item = resource === "users" ? USER : CONTACT;
    const request = respond({ items: [item, item], total: 45 });
    const args = [resource, "list", "--limit", "2", "--offset", "40"];
    expect(await run(request, [...args, "--env", "stg"])).toBe(0);

    const url = new URL(String(request.mock.calls[0][0]));
    expect(url.pathname).toBe(`/admin/${resource}`);
    expect(Object.fromEntries(url.searchParams)).toEqual({
      limit: "2",
      offset: "40",
    });
    expect(stdout.at(-1)).toBe("全 45 件中 41〜42 件目");
    expect(stderr.join("\n")).toContain("--limit 2 --offset 42");
  });

  it("does not promise a page beyond what the API can return", async () => {
    const request = respond({ items: [USER], total: 20_000 });
    await run(request, ["users", "list", "--offset", "10000", "--env", "stg"]);
    expect(stderr.join("\n")).toContain("表示できません");
  });

  it("tells an empty range from an empty table", async () => {
    const request = respond({ items: [], total: 3 });
    await run(request, ["users", "list", "--offset", "10", "--env", "stg"]);
    expect(stdout).toEqual(["全 3 件中、この範囲には 0 件"]);
  });
});

describe("failures", () => {
  it.each([
    ["401", 401, { message: "unauthorized" }, 3, "admin login --env stg"],
    ["404", 404, { message: "User not found" }, 1, "(404): User not found"],
    ["500", 500, { message: "internal server error" }, 1, "(500): internal"],
    ["an unexpected body", 200, { user: {} }, 1, "形式が想定と違います"],
  ])("reports %s on stderr, with or without --json", async (_, status, body, exitCode, message) => {
    const args = ["users", "show", ID, "--env", "stg"];
    for (const extra of [[], ["--json"]]) {
      stderr = [];
      const code = await run(respond(body, status), [...args, ...extra]);
      expect(code).toBe(exitCode);
      expect(stderr.join("\n")).toContain(message);
      expect(stdout).toEqual([]);
    }
  });

  it.each([
    ["an unknown platform", ["errors", "client", "windows"]],
    ["an unknown kind", ["errors", "api", "404"]],
    ["a missing platform", ["errors", "client"]],
    ["a missing kind", ["errors", "api"]],
    ["a missing id", ["users", "show"]],
    ["an id that is not a UUID", ["contacts", "show", ".."]],
    ["an extra argument", ["users", "show", ID, ID]],
    ["an extra argument on list", ["users", "list", "x"]],
    ["an unknown subcommand", ["users", "unknown"]],
    ["a limit above the maximum", ["users", "list", "--limit", "101"]],
    ["a zero limit", ["users", "list", "--limit", "0"]],
    ["a negative offset", ["contacts", "list", "--offset=-1"]],
    ["an offset that is not a number", ["contacts", "list", "--offset", "x"]],
    ["an empty limit", ["contacts", "list", "--limit="]],
    ["--limit outside list", ["dashboard", "--limit", "1"]],
    ["--json on a session command", ["whoami", "--json"]],
  ])("rejects %s before calling the API", async (_, args) => {
    const request = vi.fn<typeof fetch>();
    expect(await run(request, [...args, "--env", "stg"])).toBe(2);
    expect(request).not.toHaveBeenCalled();
    expect(stderr.join("\n")).toContain("使い方:");
    expect(stdout).toEqual([]);
  });

  it.each(COMMANDS)("%s requires --env", async (command) => {
    const request = vi.fn<typeof fetch>();
    expect(await run(request, command.split(" "))).toBe(2);
    expect(request).not.toHaveBeenCalled();
    expect(stderr.join("\n")).toContain("--env を指定してください");
  });
});
