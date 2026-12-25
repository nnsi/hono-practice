/** 理由を表示して、既定では終了コード 1 で終わる */
export class CliError extends Error {
  constructor(
    message: string,
    readonly exitCode = 1,
  ) {
    super(message);
  }
}

/** 理由と使い方を表示して終了コード 2 で終わる */
export class UsageError extends Error {}
