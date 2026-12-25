import { CliError, UsageError } from "./errors";
import { OTA_USAGE, runOta } from "./ota/command";
import type { CliDeps } from "./types";

type Command = {
  usage: string;
  run: (args: string[], deps: CliDeps) => void;
};

const COMMANDS = new Map<string, Command>([
  ["ota", { usage: OTA_USAGE, run: runOta }],
]);

const USAGE = [...COMMANDS.values()].map(({ usage }) => usage).join("\n\n");

export function runCli(argv: string[], deps: CliDeps): number {
  const [name, ...args] = argv;
  if (name === "--help" || name === "-h") {
    deps.out(USAGE);
    return 0;
  }
  const command = name === undefined ? undefined : COMMANDS.get(name);
  if (!command) {
    deps.err(
      name === undefined
        ? "コマンドを指定してください。"
        : `不明なコマンドです: ${name}`,
    );
    deps.err(USAGE);
    return 2;
  }
  if (args.includes("--help") || args.includes("-h")) {
    deps.out(command.usage);
    return 0;
  }

  try {
    command.run(args, deps);
    return 0;
  } catch (error) {
    if (error instanceof UsageError) {
      deps.err(error.message);
      deps.err(command.usage);
      return 2;
    }
    if (error instanceof CliError) {
      deps.err(`中止: ${error.message}`);
      return 1;
    }
    throw error;
  }
}
