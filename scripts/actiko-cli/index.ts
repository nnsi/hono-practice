import { runCli } from "./cli";
import { openBrowser } from "./openBrowser";

process.exitCode = await runCli(process.argv.slice(2), {
  fetch,
  env: process.env,
  openBrowser,
  stdout: (line) => console.log(line),
  stderr: (line) => console.error(line),
});
