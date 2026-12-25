export type CommandResult = {
  /** 起動できなかった、またはシグナルで終わった場合は null */
  status: number | null;
  stdout: string;
  stderr: string;
};

export type RunCommand = (
  file: string,
  args: string[],
  options: { cwd: string; env: NodeJS.ProcessEnv },
) => CommandResult;

export type CliDeps = {
  repoRoot: string;
  /** 相対パスの引数を解決する基準 */
  cwd: string;
  env: NodeJS.ProcessEnv;
  run: RunCommand;
  fetch: typeof fetch;
  openBrowser: (url: string) => void;
  out: (line: string) => void;
  err: (line: string) => void;
};

/** admin のコマンドが使う依存。外部コマンドの実行は含めない */
export type AdminDeps = Pick<
  CliDeps,
  "repoRoot" | "env" | "fetch" | "openBrowser" | "out" | "err"
>;
