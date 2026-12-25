import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { runCli } from "../cli";
import type { CommandResult } from "../types";

const HEAD = "a".repeat(40);
const BASE = "b".repeat(40);
const OLD_BASE = "c".repeat(40);
const RUNTIME = "1.1.0-expo-ui-1";
const BUILD_ID = "3a4f1340-204e-463f-a4b6-418d73e7137b";
const ENV_VALUES = {
  BUNDLE_ID: "com.secret.bundle",
  EAS_PROJECT_ID: "secret-project-id",
  EAS_OWNER: "secret-owner",
  APPLE_TEAM_ID: "SECRETTEAM",
};
const ENV_TEXT = Object.entries(ENV_VALUES)
  .map(([name, value]) => `${name}=${value}`)
  .join("\n");

const ok = (stdout: unknown = ""): CommandResult => ({
  status: 0,
  stdout: typeof stdout === "string" ? stdout : JSON.stringify(stdout, null, 2),
  stderr: "",
});
const fail = (output: Partial<CommandResult> = {}): CommandResult => ({
  status: 1,
  stdout: "",
  stderr: "",
  ...output,
});

const makeBuild = (overrides: Record<string, unknown> = {}) => ({
  id: BUILD_ID,
  status: "FINISHED",
  platform: "IOS",
  createdAt: "2026-12-15T17:47:23.366Z",
  app: {
    id: ENV_VALUES.EAS_PROJECT_ID,
    slug: "actiko",
    ownerAccount: { id: "account-id", name: "account-from-eas" },
  },
  updateChannel: { id: "channel-id", name: "preview" },
  runtime: { id: "runtime-id", version: RUNTIME },
  gitCommitHash: BASE,
  ...overrides,
});

const makeUsage = ({
  updaters = {},
  bandwidth = {},
  updatersOverage = {},
  bandwidthOverage = {},
  overageCostCents = 0,
}: {
  updaters?: Record<string, number>;
  bandwidth?: Record<string, number>;
  updatersOverage?: Record<string, number>;
  bandwidthOverage?: Record<string, number>;
  overageCostCents?: number;
} = {}) => ({
  updates: {
    uniqueUpdaters: {
      plan: { used: 1, limit: 1000, percentUsed: 0, ...updaters },
      overage: { count: 0, costCents: 0, ...updatersOverage },
    },
    bandwidth: {
      plan: {
        usedBytes: 3472637,
        limitBytes: 107374182400,
        percentUsed: 0,
        ...bandwidth,
      },
      overage: { usedBytes: 0, costCents: 0, ...bandwidthOverage },
    },
    overageCostCents,
  },
});

const makeUpdate = (overrides: Record<string, unknown> = {}) => ({
  id: "update-id",
  group: "group-id",
  branch: "preview",
  platform: "ios",
  runtimeVersion: RUNTIME,
  ...overrides,
});

/** コマンド名ごとの応答。既定ではすべての確認が通る */
const passing = {
  "git rev-parse --git-common-dir": () => ok(".git\n"),
  "git rev-parse HEAD": () => ok(`${HEAD}\n`),
  "git status": () => ok(),
  "git cat-file": () => ok(),
  "git diff": () => ok("apps/mobile/src/a.ts\0docs/b.md\0"),
  "eas build:list": () => ok([makeBuild()]),
  "eas build:view": () => ok(makeBuild()),
  "eas account:usage": () => ok(makeUsage()),
  "eas update": () => ok([makeUpdate()]),
  "expo config": () => ok({ slug: "actiko", runtimeVersion: RUNTIME }),
};
type Responses = Record<keyof typeof passing, () => CommandResult>;

type Call = {
  key: string;
  args: string[];
  cwd: string;
  env: NodeJS.ProcessEnv;
};

let root: string;

beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), "actiko-cli-"));
  writeEnv(path.join(root, "apps/mobile/.env"));
});
afterEach(() => fs.rmSync(root, { recursive: true, force: true }));

function writeEnv(file: string, text = ENV_TEXT) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
}

async function execute(
  argv: string[],
  overrides: Partial<Responses> = {},
  repoRoot = root,
) {
  const responses: Responses = { ...passing, ...overrides };
  const calls: Call[] = [];
  const out: string[] = [];
  const err: string[] = [];
  const code = await runCli(argv, {
    repoRoot,
    cwd: repoRoot,
    env: { PATH: "/bin", EXPO_TOKEN: "secret-token" },
    run: (file, args, { cwd, env }) => {
      const [name, rest] =
        file === "git"
          ? ["git", args]
          : [args[0]?.includes("eas-cli") ? "eas" : "expo", args.slice(1)];
      const key =
        rest[0] === "rev-parse"
          ? `${name} ${rest.join(" ")}`
          : `${name} ${rest[0]}`;
      calls.push({ key, args: rest, cwd, env });
      const respond = responses[key as keyof Responses];
      if (!respond) throw new Error(`unexpected command: ${key}`);
      return respond();
    },
    fetch: () => {
      throw new Error("ota must not call fetch");
    },
    openBrowser: () => {
      throw new Error("ota must not open a browser");
    },
    out: (line) => out.push(line),
    err: (line) => err.push(line),
  });
  const find = (key: string) => calls.filter((call) => call.key === key);
  return {
    code,
    calls,
    find,
    published: find("eas update").length,
    out: out.join("\n"),
    err: err.join("\n"),
  };
}

const IOS = ["ota", "stg", "--platform", "ios", "--message", "変更の要約"];

function expectStopped(
  result: Awaited<ReturnType<typeof execute>>,
  reason: string,
) {
  expect(result.err).toContain(reason);
  expect(result.code).toBe(1);
  expect(result.published).toBe(0);
}

function expectNoEnvValues(result: Awaited<ReturnType<typeof execute>>) {
  for (const value of [...Object.values(ENV_VALUES), "secret-token"]) {
    expect(`${result.out}\n${result.err}`).not.toContain(value);
  }
}

describe("actiko ota stg: 配信", () => {
  it("すべての確認のあとに eas update を 1 回だけ起動する", async () => {
    const result = await execute(IOS);

    expect(result.err).toBe("");
    expect(result.code).toBe(0);
    expect(result.calls.map(({ key }) => key)).toEqual([
      "git status",
      "git rev-parse HEAD",
      "eas build:list",
      "git cat-file",
      "expo config",
      "git diff",
      "eas account:usage",
      "eas update",
    ]);
    expect(result.find("eas build:list")[0]?.args).toEqual([
      "build:list",
      "--channel",
      "preview",
      "--platform",
      "ios",
      "--status",
      "finished",
      "--json",
      "--non-interactive",
    ]);
    expect(result.find("git diff")[0]?.args.slice(-2)).toEqual([BASE, HEAD]);
    expect(result.find("eas account:usage")[0]?.args[1]).toBe(
      ENV_VALUES.EAS_OWNER,
    );
  });

  it.each(["ios", "android"])("eas update へ渡す引数: %s", async (platform) => {
    const result = await execute(
      ["ota", "stg", "--platform", platform, "--message", "a $(b) 'c'"],
      {
        "eas build:list": () =>
          ok([makeBuild({ platform: platform.toUpperCase() })]),
        "eas update": () => ok([makeUpdate({ platform })]),
      },
    );

    expect(result.code).toBe(0);
    const [call] = result.find("eas update");
    expect(call?.args).toEqual([
      "update",
      "--channel",
      "preview",
      "--environment",
      "preview",
      "--platform",
      platform,
      "--clear-cache",
      "--message",
      "a $(b) 'c'",
      "--json",
      "--non-interactive",
    ]);
    expect(call?.cwd).toBe(path.join(root, "apps/mobile"));
    expect(call?.env).toMatchObject(ENV_VALUES);
  });

  it("Update ID と Dashboard URL を出し、端末への反映は未確認と示す", async () => {
    const result = await execute(IOS);

    expect(result.out).toContain("Update ID: update-id");
    expect(result.out).toContain(
      "Dashboard URL: https://expo.dev/accounts/account-from-eas/projects/actiko/updates/group-id",
    );
    expect(result.out).toContain("端末への反映は確認していません");
    expectNoEnvValues(result);
  });

  it("JSON の前に警告の行が混ざっても結果を読む", async () => {
    const result = await execute(IOS, {
      "eas update": () =>
        ok(`warning: something\n${JSON.stringify([makeUpdate()], null, 2)}\n`),
    });

    expect(result.code).toBe(0);
    expect(result.out).toContain("Update ID: update-id");
  });

  it("--dry-run では確認結果を出し、配信しない", async () => {
    const result = await execute([...IOS, "--dry-run"]);

    expect(result.code).toBe(0);
    expect(result.published).toBe(0);
    expect(result.find("eas account:usage")).toHaveLength(1);
    for (const text of [HEAD, BUILD_ID, BASE, "変更ファイル数: 2", "1/1000"]) {
      expect(result.out).toContain(text);
    }
    expectNoEnvValues(result);
  });

  it("eas update が失敗しても再実行しない", async () => {
    const result = await execute(IOS, {
      "eas update": () =>
        fail({ stderr: `boom ${ENV_VALUES.EAS_OWNER} secret-token` }),
    });

    expect(result.code).toBe(1);
    expect(result.published).toBe(1);
    expect(result.err).toContain("自動では再実行しません");
    expect(result.err).toContain("boom *** ***");
    expectNoEnvValues(result);
  });

  it.each([
    ["platform", [makeUpdate({ platform: "android" })]],
    ["runtimeVersion", [makeUpdate({ runtimeVersion: "9" })]],
    ["件数", [makeUpdate(), makeUpdate({ platform: "web" })]],
  ])("配信結果の %s が期待と違えば失敗にする", async (_, updates) => {
    const result = await execute(IOS, { "eas update": () => ok(updates) });

    expect(result.code).toBe(1);
    expect(result.published).toBe(1);
    expect(result.out).toContain("Update ID: update-id");
    expect(result.err).toContain("結果が期待と違います");
  });

  it.each([
    "",
    "[]",
    "not json",
  ])("配信結果を読めなければ失敗にする: %j", async (stdout) => {
    const result = await execute(IOS, { "eas update": () => ok(stdout) });

    expect(result.code).toBe(1);
    expect(result.published).toBe(1);
    expect(result.err).toContain("再実行せず Dashboard で確認");
  });
});

describe("actiko ota stg: 引数", () => {
  it.each([
    ["platform なし", ["ota", "stg", "--message", "x"]],
    ["all", ["ota", "stg", "--platform", "all", "--message", "x"]],
    ["web", ["ota", "stg", "--platform", "web", "--message", "x"]],
    ["message なし", ["ota", "stg", "--platform", "ios"]],
    ["空の message", ["ota", "stg", "--platform", "ios", "--message", " "]],
    [
      "production",
      ["ota", "production", "--platform", "ios", "--message", "x"],
    ],
    ["配信先なし", ["ota", "--platform", "ios", "--message", "x"]],
    ["channel の指定", [...IOS, "--channel", "production"]],
    ["environment の指定", [...IOS, "--environment", "production"]],
    ["build ID でない --build", [...IOS, "--build", "--json"]],
    ["build ID でない --build=", [...IOS, "--build=latest"]],
    ["不明なコマンド", ["build"]],
    ["コマンドなし", []],
  ])("使い方を出して 0 以外で終わる: %s", async (_, argv) => {
    const result = await execute(argv);

    expect(result.code).toBe(2);
    expect(result.err).toContain("使い方:");
    expect(result.calls).toEqual([]);
  });

  it("--help は使い方を出して 0 で終わる", async () => {
    const result = await execute(["ota", "--help"]);

    expect(result.code).toBe(0);
    expect(result.out).toContain("使い方:");
  });
});

describe("actiko ota stg: 環境変数ファイル", () => {
  it("worktree に無ければ本体の作業ツリーのファイルを使う", async () => {
    const worktree = path.join(root, "worktrees/x");
    fs.mkdirSync(worktree, { recursive: true });
    const result = await execute(
      IOS,
      {
        "git rev-parse --git-common-dir": () => ok(`${root}/.git\n`),
      },
      worktree,
    );

    expect(result.code).toBe(0);
    expect(result.find("eas update")[0]?.env).toMatchObject(ENV_VALUES);
  });

  it("--env-file を優先する", async () => {
    writeEnv(path.join(root, "other.env"), `${ENV_TEXT}\nEXTRA=1`);
    const result = await execute([...IOS, "--env-file", "other.env"]);

    expect(result.code).toBe(0);
    expect(result.find("eas update")[0]?.env.EXTRA).toBe("1");
  });

  it("どこにも無ければ止める", async () => {
    fs.rmSync(path.join(root, "apps/mobile/.env"));
    expectStopped(await execute(IOS), "apps/mobile/.env がありません");
  });

  it("--env-file のファイルが無ければ、既定のファイルに戻らず止める", async () => {
    expectStopped(
      await execute([...IOS, "--env-file", "missing.env"]),
      "--env-file のファイルがありません",
    );
  });

  it("必要な変数が無ければ、値を出さずに止める", async () => {
    writeEnv(
      path.join(root, "apps/mobile/.env"),
      `EAS_PROJECT_ID=${ENV_VALUES.EAS_PROJECT_ID}`,
    );
    const result = await execute(IOS);

    expectStopped(result, "EAS_OWNER が");
    expectNoEnvValues(result);
  });
});

describe("actiko ota stg: 作業ツリー", () => {
  it.each([
    " M apps/mobile/src/a.ts",
    "?? packages/domain/new.ts",
    " M package.json",
    "M  pnpm-lock.yaml",
    " D patches/x.patch",
    "?? apps/mobile/src/日本語.ts",
  ])("配信に入る未コミットの変更で止める: %s", async (entry) => {
    expectStopped(
      await execute(IOS, {
        "git status": () => ok(`?? docs/x.md\0${entry}\0`),
      }),
      entry.slice(3),
    );
  });

  it("配信に入らない変更では止めない", async () => {
    const result = await execute(IOS, {
      "git status": () =>
        ok("?? docs/diary-cc-logs/a.md\0 M apps/backend/app.ts\0"),
    });
    expect(result.code).toBe(0);
  });

  it("git の失敗で止める", async () => {
    expectStopped(
      await execute(IOS, { "git status": () => fail() }),
      "git status",
    );
  });
});

describe("actiko ota stg: 基準 build", () => {
  it("一覧の順序によらず最新の build を使う", async () => {
    const result = await execute(IOS, {
      "eas build:list": () =>
        ok([
          makeBuild({
            createdAt: "2026-01-01T00:00:00.000Z",
            gitCommitHash: OLD_BASE,
          }),
          makeBuild(),
        ]),
    });
    expect(result.find("git diff")[0]?.args).toContain(BASE);
  });

  it("--build の build を基準にする", async () => {
    const result = await execute([...IOS, "--build", BUILD_ID], {
      "eas build:view": () => ok(makeBuild({ gitCommitHash: OLD_BASE })),
    });

    expect(result.code).toBe(0);
    expect(result.find("eas build:list")).toEqual([]);
    expect(result.find("eas build:view")[0]?.args).toEqual([
      "build:view",
      BUILD_ID,
      "--json",
    ]);
    expect(result.find("git diff")[0]?.args).toContain(OLD_BASE);
  });

  it.each([
    ["channel が production", { updateChannel: { name: "production" } }],
    ["channel が 不明", { updateChannel: undefined }],
    ["platform が android", { platform: "ANDROID" }],
    ["状態が ERRORED", { status: "ERRORED" }],
    ["別のプロジェクト", { app: { ...makeBuild().app, id: "other" } }],
  ])("--build が条件に合わなければ止める: %s", async (reason, overrides) => {
    expectStopped(
      await execute([...IOS, "--build", BUILD_ID], {
        "eas build:view": () => ok(makeBuild(overrides)),
      }),
      reason,
    );
  });

  it.each([
    ["build が無い", ok([]), "build がありません"],
    ["JSON でない", ok("oops"), "解釈できません"],
    ["形が違う", ok([{ id: "x" }]), "解釈できません"],
    ["eas の失敗", fail(), "eas build:list に失敗"],
    [
      "commit が無い",
      ok([makeBuild({ gitCommitHash: undefined })]),
      "commit を取得できません",
    ],
    [
      "runtimeVersion が無い",
      ok([makeBuild({ runtime: undefined })]),
      "runtimeVersion を取得できません",
    ],
  ])("基準 build を特定できなければ止める: %s", async (_, response, reason) => {
    expectStopped(
      await execute(IOS, { "eas build:list": () => response }),
      reason,
    );
  });

  it("commit がローカルに無ければ止める", async () => {
    expectStopped(
      await execute(IOS, { "git cat-file": () => fail() }),
      "ローカルにありません",
    );
  });

  it("未ログインならログイン操作をせずに止める", async () => {
    // eas は JSON 出力へ切り替える前のエラーを stdout に書く
    const result = await execute(IOS, {
      "eas build:list": () =>
        fail({
          stdout:
            "An Expo user account is required to proceed.\nEither log in with eas login or set the EXPO_TOKEN environment variable",
          stderr: "Error: build:list command failed.",
        }),
    });

    expectStopped(result, "EAS にログインしていません");
    expect(result.calls.at(-1)?.key).toBe("eas build:list");
  });
});

describe("actiko ota stg: 互換性", () => {
  it("runtimeVersion が違えば止める", async () => {
    expectStopped(
      await execute(IOS, {
        "expo config": () => ok({ runtimeVersion: "2.0.0" }),
      }),
      "runtimeVersion が一致しません",
    );
  });

  it("platform 別の runtimeVersion を優先して照合する", async () => {
    expectStopped(
      await execute(IOS, {
        "expo config": () =>
          ok({ runtimeVersion: RUNTIME, ios: { runtimeVersion: "2.0.0" } }),
      }),
      "runtimeVersion が一致しません",
    );
  });

  it.each([
    ["失敗", fail({ stderr: ENV_VALUES.BUNDLE_ID })],
    ["値なし", ok({})],
    ["policy", ok({ runtimeVersion: { policy: "appVersion" } })],
  ])("runtimeVersion を解決できなければ止める: %s", async (_, response) => {
    const result = await execute(IOS, { "expo config": () => response });

    expectStopped(result, "app.config.ts");
    expectNoEnvValues(result);
  });

  it.each([
    "pnpm-lock.yaml",
    "apps/mobile/ios/日本語.swift",
  ])("native 変更があればファイル名を出して止める: %s", async (file) => {
    const result = await execute(IOS, {
      "git diff": () => ok(`apps/mobile/src/a.ts\0${file}\0`),
    });

    expectStopped(result, `  - ${file}`);
    expect(result.err).not.toContain("apps/mobile/src/a.ts");
  });

  it("差分を取得できなければ止める", async () => {
    expectStopped(await execute(IOS, { "git diff": () => fail() }), "git diff");
  });
});

describe("actiko ota stg: 利用枠", () => {
  it.each([
    ["利用者 100%", makeUsage({ updaters: { percentUsed: 100 } })],
    ["利用者が上限", makeUsage({ updaters: { used: 1000 } })],
    ["帯域 100%", makeUsage({ bandwidth: { percentUsed: 100 } })],
    ["帯域が上限", makeUsage({ bandwidth: { usedBytes: 107374182400 } })],
    ["利用者の超過", makeUsage({ updatersOverage: { count: 1 } })],
    ["利用者の超過料金", makeUsage({ updatersOverage: { costCents: 1 } })],
    ["帯域の超過", makeUsage({ bandwidthOverage: { usedBytes: 1 } })],
    ["帯域の超過料金", makeUsage({ bandwidthOverage: { costCents: 1 } })],
    ["超過料金の合計", makeUsage({ overageCostCents: 1 })],
  ])("上限以上か超過なら止める: %s", async (_, usage) => {
    expectStopped(
      await execute(IOS, { "eas account:usage": () => ok(usage) }),
      "上限に達しているか、超過しています",
    );
  });

  it.each([
    ["JSON でない", "oops"],
    ["updates が無い", {}],
    ["上限が 0", makeUsage({ updaters: { limit: 0 } })],
  ])("解釈できなければ止める: %s", async (_, usage) => {
    expectStopped(
      await execute(IOS, { "eas account:usage": () => ok(usage) }),
      "利用枠を解釈できません",
    );
  });

  it("取得に失敗したら、アカウント名を伏せて止める", async () => {
    const result = await execute(IOS, {
      "eas account:usage": () =>
        fail({ stderr: `Account "${ENV_VALUES.EAS_OWNER}" not found` }),
    });

    expectStopped(result, 'Account "***" not found');
    expectNoEnvValues(result);
  });
});
