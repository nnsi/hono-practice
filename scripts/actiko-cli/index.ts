import path from "node:path";
import { fileURLToPath } from "node:url";

import { runCli } from "./cli";
import { openBrowser } from "./openBrowser";
import { runCommand } from "./runCommand";

process.exitCode = await runCli(process.argv.slice(2), {
  repoRoot: path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../.."),
  // pnpm はスクリプトをルートで起動するため、利用者がいた場所は INIT_CWD で受け取る
  cwd: process.env.INIT_CWD ?? process.cwd(),
  env: process.env,
  run: runCommand,
  fetch,
  openBrowser,
  out: (line) => process.stdout.write(`${line}\n`),
  err: (line) => process.stderr.write(`${line}\n`),
});
