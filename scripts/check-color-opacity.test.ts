import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { afterEach, describe, expect, it } from "vitest";

const guardPath = path.resolve("scripts/check-color-opacity.js");
const targetDirs = ["apps/mobile/src", "apps/mobile/app", "apps/frontend/src"];
const temporaryDirectories: string[] = [];

function runGuard(files: Record<string, string>) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "color-opacity-"));
  temporaryDirectories.push(root);
  for (const dir of targetDirs) {
    fs.mkdirSync(path.join(root, dir), { recursive: true });
  }
  for (const [relativePath, contents] of Object.entries(files)) {
    const filePath = path.join(root, relativePath);
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    fs.writeFileSync(filePath, contents, "utf8");
  }
  const result = spawnSync(process.execPath, [guardPath], {
    cwd: root,
    encoding: "utf8",
  });
  return { exitCode: result.status, output: result.stdout + result.stderr };
}

afterEach(() => {
  for (const directory of temporaryDirectories.splice(0)) {
    fs.rmSync(directory, { force: true, recursive: true });
  }
});

describe("check-color-opacity", () => {
  it.each(targetDirs)("%s の違反をファイルと行つきで報告する", (dir) => {
    const result = runGuard({
      [`${dir}/nested/Bad.tsx`]:
        'const a = 1;\nconst b = "bg-blue-50 dark:bg-blue-900/200 rounded";\n',
    });

    expect(result.exitCode).toBe(1);
    expect(result.output).toContain(
      `${dir}/nested/Bad.tsx:2 \`bg-blue-900/200\``,
    );
  });

  it("1 行に複数ある違反と、複数ファイルの違反をすべて報告する", () => {
    const result = runGuard({
      "apps/mobile/src/A.tsx": '"bg-red-900/200 text-white/101"',
      "apps/frontend/src/B.tsx": '"hover:border-t-gray-200/500"',
    });

    expect(result.exitCode).toBe(1);
    expect(result.output).toContain("apps/mobile/src/A.tsx:1 `bg-red-900/200`");
    expect(result.output).toContain("apps/mobile/src/A.tsx:1 `text-white/101`");
    expect(result.output).toContain(
      "apps/frontend/src/B.tsx:1 `border-t-gray-200/500`",
    );
  });

  it.each([
    "bg-[#fff]/200",
    "!bg-black/150",
    "from-blue-500/120",
  ])("%s を違反にする", (className) => {
    const result = runGuard({
      "apps/mobile/app/index.tsx": `<View className="${className}" />`,
    });
    expect(result.exitCode).toBe(1);
  });

  it.each([
    "dark:bg-blue-900/20",
    "bg-blue-900/100",
    "bg-black/0",
    "bg-blue-500",
    "w-1/2",
    "text-sm/120",
    "https://example.com/bg-image/200",
  ])("%s では失敗しない", (value) => {
    const result = runGuard({
      "apps/mobile/src/Good.tsx": `const value = "${value}";`,
    });
    expect(result).toEqual({ exitCode: 0, output: "" });
  });

  it("対象外のフォルダは検査しない", () => {
    const result = runGuard({
      "apps/backend/x.ts": '"bg-blue-900/200"',
    });
    expect(result.exitCode).toBe(0);
  });
});
