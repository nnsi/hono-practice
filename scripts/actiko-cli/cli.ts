import { ADMIN_USAGE, runAdminCommand } from "./admin/commands";
import { CliError, EXIT_CODE, UsageError } from "./cliError";
import type { CliContext } from "./context";

const USAGE = `使い方: pnpm actiko <コマンド>

${ADMIN_USAGE}`;

export async function runCli(
  argv: string[],
  context: CliContext,
): Promise<number> {
  const [group, ...rest] = argv;
  try {
    if (group === "--help" || group === "-h") {
      context.stdout(USAGE);
      return EXIT_CODE.ok;
    }
    if (group !== "admin") {
      throw new UsageError(
        group ? `不明なコマンドです: ${group}` : "コマンドを指定してください",
      );
    }
    await runAdminCommand(rest, context);
    return EXIT_CODE.ok;
  } catch (error) {
    if (!(error instanceof CliError)) {
      // 想定外のエラーの本文には要求の内容が混じりうるため、種類だけを出す
      const name = error instanceof Error ? error.name : "unknown";
      context.stderr(`予期しないエラーで終了しました (${name})`);
      return EXIT_CODE.failure;
    }
    context.stderr(error.message);
    if (error instanceof UsageError) context.stderr(`\n${USAGE}`);
    return error.exitCode;
  }
}
