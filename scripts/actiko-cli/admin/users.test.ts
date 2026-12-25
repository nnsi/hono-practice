import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { runCli } from "../cli";
import { saveSession, sessionFilePath } from "./sessionStore";

const API = "https://api.example.com";
const ID = "00000000-0000-4000-8000-000000000001";
const LOGIN_ID = "target@example.com";
const BEFORE = {
  plan: "free",
  status: "expired",
  currentPeriodStart: "2026-01-01T00:00:00.000Z",
  currentPeriodEnd: "2026-02-01T00:00:00.000Z",
  paymentProvider: "polar",
  paymentProviderId: "polar-1",
};

let home: string;
let out: string[];
let err: string[];

beforeEach(async () => {
  home = await mkdtemp(path.join(tmpdir(), "actiko-cli-users-"));
  out = [];
  err = [];
});

afterEach(async () => {
  await rm(home, { recursive: true, force: true });
});

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status });
}

type ApiOptions = {
  user?: { loginId?: string; name?: string | null };
  subscription?: typeof BEFORE | null;
  /** PUT / DELETE の応答。省略時は成功 */
  mutate?: () => Response;
};

async function run(args: string[], options: ApiOptions = {}) {
  const { user, subscription = BEFORE, mutate } = options;
  const request = vi.fn<typeof fetch>(async (_input, init) => {
    const method = init?.method;
    if (method === "GET") {
      return json({
        user: { id: ID, loginId: LOGIN_ID, name: "対象", ...user },
        subscription,
      });
    }
    if (mutate) return mutate();
    return method === "PUT"
      ? json({ ...BEFORE, plan: "premium", status: "active" })
      : json({
          deletedUserId: ID,
          deletionCounts: { activityLogs: 12, user: 1 },
        });
  });
  const env = { HOME: home, XDG_CONFIG_HOME: home, ACTIKO_STG_API_URL: API };
  await saveSession(sessionFilePath("stg", env), {
    apiUrl: API,
    token: "token",
  });
  const code = await runCli(["admin", "users", ...args], {
    fetch: request,
    env,
    openBrowser: () => {},
    repoRoot: home,
    cwd: home,
    run: () => {
      throw new Error("admin must not run external commands");
    },
    out: (line) => out.push(line),
    err: (line) => err.push(line),
  });
  const requests = request.mock.calls.map(([input, init]) => ({
    method: init?.method,
    url: String(input),
    body: typeof init?.body === "string" ? JSON.parse(init.body) : undefined,
  }));
  return {
    code,
    requests,
    mutations: requests.filter(({ method }) => method !== "GET"),
  };
}

const SET = [
  "set-subscription",
  ID,
  "--env",
  "stg",
  "--plan",
  "premium",
  "--status",
  "active",
];
const DELETE = ["delete", ID, "--env", "stg"];
const CONFIRMED = [...DELETE, "--confirm-login-id", LOGIN_ID];

describe("users set-subscription", () => {
  it.each([
    ["omits both periods", [], {}],
    [
      "sends dates as given",
      ["--period-start", "2026-12-01", "--period-end", "2027-01-31"],
      { currentPeriodStart: "2026-12-01", currentPeriodEnd: "2027-01-31" },
    ],
    [
      "sends null for none",
      ["--period-start", "none", "--period-end", "none"],
      { currentPeriodStart: null, currentPeriodEnd: null },
    ],
    [
      "treats each period separately",
      ["--period-end", "none"],
      { currentPeriodEnd: null },
    ],
  ])("%s", async (_, args, periods) => {
    const { code, mutations } = await run([...SET, ...args]);
    expect(code).toBe(0);
    // toStrictEqual は JSON に無い項目と null を区別する
    expect(mutations).toStrictEqual([
      {
        method: "PUT",
        url: `${API}/admin/users/${ID}/subscription`,
        body: { plan: "premium", status: "active", ...periods },
      },
    ]);
  });

  it("shows the values before and after, including the payment provider", async () => {
    await run([...SET, "--period-end", "2027-01-31", "--dry-run"]);
    const text = out.join("\n");
    const [before, after] = text.split("変更後:");
    expect(before).toContain("環境: stg");
    expect(before).toContain("プラン: free");
    expect(before).toContain("期間終了: 2026-02-01T00:00:00.000Z");
    expect(before).toContain("決済元: polar");
    expect(after).toContain("プラン: premium");
    expect(after).toContain("ステータス: active");
    expect(after).toContain("期間開始: 2026-01-01T00:00:00.000Z");
    expect(after).toContain("期間終了: 2027-01-31T00:00:00.000Z");
    expect(after).toContain("決済元: admin_manual");
    expect(after).toContain("決済元の ID: なし");
  });

  it("handles a user without a subscription", async () => {
    const { code } = await run([...SET, "--dry-run", "--json"], {
      subscription: null,
    });
    expect(code).toBe(0);
    expect(JSON.parse(out.join("\n"))).toMatchObject({
      dryRun: true,
      before: null,
      after: { plan: "premium", currentPeriodStart: null },
    });
  });

  it("prints only JSON to stdout with --json", async () => {
    await run([...SET, "--json"]);
    expect(JSON.parse(out.join("\n"))).toMatchObject({
      environment: "stg",
      dryRun: false,
      user: { id: ID, loginId: LOGIN_ID },
      before: { plan: "free" },
      after: { plan: "premium" },
    });
    expect(err.join("\n")).toContain("変更前:");
  });
});

describe("users delete", () => {
  it("deletes once and shows the result when the login ID matches", async () => {
    const { code, requests } = await run(CONFIRMED);
    expect(code).toBe(0);
    expect(requests).toEqual([
      { method: "GET", url: `${API}/admin/users/${ID}`, body: undefined },
      {
        method: "DELETE",
        url: `${API}/admin/users/${ID}`,
        body: { loginIdConfirmation: LOGIN_ID },
      },
    ]);
    const text = out.join("\n");
    for (const expected of [
      "環境: stg",
      `ID: ${ID}`,
      LOGIN_ID,
      "対象",
      "取り消せません",
      `削除しました: ${ID}`,
      "activityLogs: 12",
    ]) {
      expect(text).toContain(expected);
    }
  });

  it("prints the deletion result as JSON", async () => {
    await run([...CONFIRMED, "--json"]);
    expect(JSON.parse(out.join("\n"))).toMatchObject({
      dryRun: false,
      deletedUserId: ID,
      deletionCounts: { activityLogs: 12, user: 1 },
    });
    expect(err.join("\n")).toContain("取り消せません");
  });

  it.each([
    ["missing", DELETE],
    ["empty", [...DELETE, "--confirm-login-id="]],
  ])("calls no API when the confirmation is %s", async (_, args) => {
    // 空のログイン ID を持つユーザーとも一致させない
    const { code, requests } = await run(args, { user: { loginId: "" } });
    expect(code).toBe(2);
    expect(requests).toEqual([]);
  });

  it.each([
    "other@example.com",
    LOGIN_ID.toUpperCase(),
    `${LOGIN_ID} `,
  ])("does not delete when the confirmation is %j", async (value) => {
    const { code, mutations } = await run([
      ...DELETE,
      "--confirm-login-id",
      value,
    ]);
    expect(code).toBe(1);
    expect(mutations).toEqual([]);
    expect(err.join("\n")).toContain("一致しません");
  });

  it("does not let a user name forge the output", async () => {
    await run([...CONFIRMED, "--dry-run"], {
      user: { name: "a\n環境: local\u001b[2K\u009b2K\u202e" },
    });
    expect(out.filter((line) => /[\p{Cc}\p{Cf}]/u.test(line))).toEqual([]);
  });

  it.each(["--force", "--yes", "-y"])("has no %s option", async (flag) => {
    const { code, requests } = await run([...DELETE, flag]);
    expect(code).toBe(2);
    expect(requests).toEqual([]);
  });
});

describe("both commands", () => {
  it.each([
    ["set-subscription", SET],
    ["delete", CONFIRMED],
  ])("%s changes nothing with --dry-run", async (_, args) => {
    const { code, requests } = await run([...args, "--dry-run"]);
    expect(code).toBe(0);
    expect(requests.map(({ method }) => method)).toEqual(["GET"]);
    expect(out.at(-1)).toContain("--dry-run");
  });

  it.each([
    ["unknown plan", [...SET, "--plan", "gold"]],
    ["unknown status", [...SET, "--status", "done"]],
    ["missing plan", ["set-subscription", ID, "--env", "stg"]],
    ["impossible date", [...SET, "--period-end", "2026-02-30"]],
    ["date with time", [...SET, "--period-start", "2026-02-01T00:00:00Z"]],
    ["empty date", [...SET, "--period-start="]],
    ["ID that is not a UUID", ["delete", "..", ...CONFIRMED.slice(2)]],
    ["extra ID", [...CONFIRMED, ID]],
    ["missing --env", ["delete", ID, "--confirm-login-id", LOGIN_ID]],
    ["unknown command", ["remove", ID, "--env", "stg"]],
  ])("rejects %s before calling the API", async (_, args) => {
    const { code, requests } = await run(args);
    expect(code).toBe(2);
    expect(requests).toEqual([]);
  });

  const unreachable = () => {
    throw new TypeError("socket closed");
  };
  it.each([
    ["set-subscription", "a lost connection", SET, unreachable],
    ["delete", "a lost connection", CONFIRMED, unreachable],
    ["delete", "a 500", CONFIRMED, () => json({ message: "x" }, 500)],
    ["delete", "an unreadable result", CONFIRMED, () => json({})],
  ])("%s does not retry after %s", async (_name, _case, args, mutate) => {
    const { code, mutations } = await run(args, { mutate });
    expect(code).toBe(1);
    expect(mutations).toHaveLength(1);
    expect(err.join("\n")).toContain(`admin users show ${ID} --env stg`);
  });

  it.each([
    [400, 1],
    [401, 3],
  ])("reports a %i as rejected", async (status, exitCode) => {
    const { code, mutations } = await run(CONFIRMED, {
      mutate: () => json({ message: "loginId confirmation mismatch" }, status),
    });
    expect(code).toBe(exitCode);
    expect(mutations).toHaveLength(1);
    expect(err.join("\n")).not.toContain("users show");
  });
});
