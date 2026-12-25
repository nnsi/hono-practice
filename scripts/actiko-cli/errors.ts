/** 理由を表示して終了コード 1 で終わる */
export class CliError extends Error {}

/** 理由と使い方を表示して終了コード 2 で終わる */
export class UsageError extends Error {}
