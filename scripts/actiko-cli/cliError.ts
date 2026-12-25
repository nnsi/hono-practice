export const EXIT_CODE = {
  ok: 0,
  failure: 1,
  usage: 2,
  unauthenticated: 3,
} as const;

/** message はそのまま利用者に表示する。トークンやコードを含めない */
export class CliError extends Error {
  constructor(
    message: string,
    readonly exitCode: number = EXIT_CODE.failure,
  ) {
    super(message);
  }
}

export class UsageError extends CliError {
  constructor(message: string) {
    super(message, EXIT_CODE.usage);
  }
}
