import { spawnSync } from "node:child_process";

import type { RunCommand } from "./types";

/** シェルを介さず、引数を配列のまま渡して起動する */
export const runCommand: RunCommand = (file, args, { cwd, env }) => {
  const result = spawnSync(file, args, {
    cwd,
    env,
    encoding: "utf8",
    maxBuffer: 256 * 1024 * 1024,
    stdio: ["ignore", "pipe", "pipe"],
  });
  return {
    status: result.error ? null : result.status,
    stdout: result.stdout ?? "",
    stderr: result.stderr ?? "",
  };
};
