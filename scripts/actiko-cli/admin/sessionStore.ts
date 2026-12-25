import { randomUUID } from "node:crypto";
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import path from "node:path";

import { z } from "zod";

import { CliError } from "../cliError";
import type { CliContext } from "../context";
import type { AdminEnvironment } from "./environment";

export const sessionTokenSchema = z.string().regex(/^[A-Za-z0-9_-]+$/);

const storedSessionSchema = z.object({
  // 発行元と違う接続先へトークンを送らないために記録する
  apiUrl: z.string(),
  token: sessionTokenSchema,
});

export type StoredSession = z.infer<typeof storedSessionSchema>;

function configDir(env: CliContext["env"]): string {
  if (process.platform === "win32" && env.APPDATA) {
    return path.join(env.APPDATA, "actiko");
  }
  // XDG の仕様どおり、相対パスは無視する (リポジトリの中に作らない)
  const base =
    env.XDG_CONFIG_HOME && path.isAbsolute(env.XDG_CONFIG_HOME)
      ? env.XDG_CONFIG_HOME
      : path.join(env.HOME || homedir(), ".config");
  return path.join(base, "actiko");
}

export function sessionFilePath(
  environment: AdminEnvironment,
  env: CliContext["env"],
): string {
  return path.join(configDir(env), `admin-session.${environment}.json`);
}

export async function saveSession(
  file: string,
  session: StoredSession,
): Promise<void> {
  // 既存ファイルの権限が緩くても 0600 になるよう、新しく作って置き換える
  const temporary = `${file}.${randomUUID()}.tmp`;
  try {
    await mkdir(path.dirname(file), { recursive: true, mode: 0o700 });
    await writeFile(temporary, JSON.stringify(session), {
      mode: 0o600,
      flag: "wx",
    });
    await rename(temporary, file);
  } catch {
    await rm(temporary, { force: true }).catch(() => {});
    throw new CliError(`セッションを保存できません: ${file}`);
  }
}

/** 無い、または読めない形なら undefined (未ログインとして扱う) */
export async function loadSession(
  file: string,
): Promise<StoredSession | undefined> {
  try {
    return storedSessionSchema.parse(JSON.parse(await readFile(file, "utf8")));
  } catch {
    return undefined;
  }
}

export async function deleteSession(file: string): Promise<void> {
  await rm(file, { force: true });
}
