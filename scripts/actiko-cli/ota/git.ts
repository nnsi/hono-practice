import path from "node:path";

import { CliError } from "../errors";
import type { CliDeps } from "../types";

// eas update は作業ツリーの中身をバンドルするため、ここの未コミット変更は配信に混ざる
const BUNDLED_PREFIXES = ["apps/mobile/", "packages/", "patches/"];
const BUNDLED_ROOT_FILES = new Set([
  ".npmrc",
  "app.json",
  "eas.json",
  "package.json",
  "pnpm-lock.yaml",
  "pnpm-workspace.yaml",
  "tsconfig.json",
]);

function git(deps: CliDeps, args: string[]): string {
  const result = deps.run("git", args, { cwd: deps.repoRoot, env: deps.env });
  if (result.status !== 0) {
    throw new CliError(`git ${args[0]} に失敗しました。`);
  }
  return result.stdout;
}

export function findMainWorktree(deps: CliDeps): string {
  const commonDir = git(deps, ["rev-parse", "--git-common-dir"]).trim();
  return path.dirname(path.resolve(deps.repoRoot, commonDir));
}

export function getHeadCommit(deps: CliDeps): string {
  return git(deps, ["rev-parse", "HEAD"]).trim();
}

// ファイル一覧は -z で受け取る。既定の出力は日本語などを含むパスを引用符で囲むので、
// 前方一致の判定をすり抜けてしまう。
const splitNul = (output: string) => output.split("\0").filter(Boolean);

export function assertBundledFilesCommitted(deps: CliDeps): void {
  const dirty = splitNul(
    git(deps, [
      "status",
      "--porcelain=v1",
      "-z",
      "--no-renames",
      "--untracked-files=all",
    ]),
  )
    .map((entry) => entry.slice(3))
    .filter(
      (file) =>
        BUNDLED_ROOT_FILES.has(file) ||
        BUNDLED_PREFIXES.some((prefix) => file.startsWith(prefix)),
    );
  if (dirty.length > 0) {
    throw new CliError(
      `配信に入る場所に未コミットの変更があります:\n${formatFiles(dirty)}`,
    );
  }
}

export function assertCommitExists(deps: CliDeps, commit: string): void {
  const result = deps.run("git", ["cat-file", "-e", `${commit}^{commit}`], {
    cwd: deps.repoRoot,
    env: deps.env,
  });
  if (result.status !== 0) {
    throw new CliError(
      `基準 build の commit ${commit} がローカルにありません。git fetch で取得してください。`,
    );
  }
}

export function listChangedFiles(
  deps: CliDeps,
  base: string,
  head: string,
): string[] {
  return splitNul(
    git(deps, ["diff", "--name-only", "--no-renames", "-z", base, head]),
  );
}

export function formatFiles(files: string[]): string {
  return files.map((file) => `  - ${file}`).join("\n");
}
