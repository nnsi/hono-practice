import { z } from "zod";

import { UsageError } from "../errors";
import { parseBody } from "./apiClient";
import {
  apiErrorsSchema,
  clientErrorsSchema,
  contactDetailSchema,
  contactListSchema,
  dashboardSchema,
  userDetailSchema,
  userListSchema,
} from "./readSchemas";
import {
  apiErrorsView,
  clientErrorsView,
  contactDetailView,
  contactListView,
  dashboardView,
  userDetailView,
  userListView,
} from "./readViews";

// adminRoute.ts の既定値と上限。API は範囲外の値を黙って丸めるため、送る前に断る
const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 100;
const MAX_OFFSET = 10_000;

// ClientErrorSection.tsx が使う値
const CLIENT_ERROR_PLATFORMS = ["web", "ios", "android"] as const;
const API_ERROR_KINDS = ["5xx", "400"] as const;

type ReadOptions = { limit?: string; offset?: string };

type View = {
  lines: string[];
  /** 結果ではない案内。標準エラーに出す */
  hint?: string;
};

export type ReadCommand = {
  path: `/admin/${string}`;
  /** 応答を検証して表示を作る。形式が違えば CliError */
  view: (body: unknown) => View;
};

function readCommand<T>(
  path: ReadCommand["path"],
  schema: z.ZodType<T>,
  view: (data: T) => string[],
): ReadCommand {
  return { path, view: (body) => ({ lines: view(parseBody(body, schema)) }) };
}

function parseInteger(
  name: string,
  value: string | undefined,
  { min, max }: { min: number; max: number },
): number | undefined {
  if (value === undefined) return undefined;
  const number = /^\d+$/.test(value) ? Number(value) : Number.NaN;
  if (!(number >= min && number <= max)) {
    throw new UsageError(`${name} は ${min} から ${max} の整数です: ${value}`);
  }
  return number;
}

function listCommand<T extends { items: unknown[]; total: number }>(
  resource: "users" | "contacts",
  schema: z.ZodType<T>,
  view: (data: T) => string[],
  options: ReadOptions,
): ReadCommand {
  const limit =
    parseInteger("--limit", options.limit, { min: 1, max: MAX_LIMIT }) ??
    DEFAULT_LIMIT;
  const offset =
    parseInteger("--offset", options.offset, { min: 0, max: MAX_OFFSET }) ?? 0;
  return {
    path: `/admin/${resource}?limit=${limit}&offset=${offset}`,
    view: (body) => {
      const data = parseBody(body, schema);
      const count = data.items.length;
      if (count === 0) {
        return { lines: [`全 ${data.total} 件中、この範囲には 0 件`] };
      }
      const next = offset + count;
      const lines = [
        ...view(data),
        "",
        `全 ${data.total} 件中 ${offset + 1}〜${next} 件目`,
      ];
      if (next >= data.total) return { lines };
      return {
        lines,
        hint:
          next <= MAX_OFFSET
            ? `続きがあります。--limit ${limit} --offset ${next} で表示できます`
            : `続きがありますが、--offset の上限 (${MAX_OFFSET}) を超えるため表示できません`,
      };
    },
  };
}

function parseId(value: string): string {
  if (!z.string().uuid().safeParse(value).success) {
    throw new UsageError(`ID は UUID で指定してください: ${value}`);
  }
  return value;
}

function parseChoice<T extends string>(
  name: string,
  value: string,
  choices: readonly T[],
): T {
  const choice = choices.find((candidate) => candidate === value);
  if (!choice) {
    throw new UsageError(
      `${name} は ${choices.join(" / ")} のいずれかです: ${value}`,
    );
  }
  return choice;
}

const WITHOUT_ARGUMENT = new Map<
  string,
  { paged: boolean; create: (options: ReadOptions) => ReadCommand }
>([
  [
    "dashboard",
    {
      paged: false,
      create: () =>
        readCommand("/admin/dashboard", dashboardSchema, dashboardView),
    },
  ],
  [
    "users list",
    {
      paged: true,
      create: (options) =>
        listCommand("users", userListSchema, userListView, options),
    },
  ],
  [
    "contacts list",
    {
      paged: true,
      create: (options) =>
        listCommand("contacts", contactListSchema, contactListView, options),
    },
  ],
]);

const WITH_ARGUMENT = new Map<
  string,
  { argument: string; create: (value: string) => ReadCommand }
>([
  [
    "users show",
    {
      argument: "<id>",
      create: (value) =>
        readCommand(
          `/admin/users/${parseId(value)}`,
          userDetailSchema,
          userDetailView,
        ),
    },
  ],
  [
    "contacts show",
    {
      argument: "<id>",
      create: (value) =>
        readCommand(
          `/admin/contacts/${parseId(value)}`,
          contactDetailSchema,
          contactDetailView,
        ),
    },
  ],
  [
    "errors client",
    {
      argument: `<${CLIENT_ERROR_PLATFORMS.join("|")}>`,
      create: (value) =>
        readCommand(
          `/admin/client-errors/${parseChoice("platform", value, CLIENT_ERROR_PLATFORMS)}`,
          clientErrorsSchema,
          clientErrorsView,
        ),
    },
  ],
  [
    "errors api",
    {
      argument: `<${API_ERROR_KINDS.join("|")}>`,
      create: (value) =>
        readCommand(
          `/admin/api-errors/${parseChoice("kind", value, API_ERROR_KINDS)}`,
          apiErrorsSchema,
          apiErrorsView,
        ),
    },
  ],
]);

/** 参照系のコマンドを解釈する。該当しなければ undefined、引数の誤りは UsageError */
export function parseReadCommand(
  positionals: string[],
  options: ReadOptions,
): ReadCommand | undefined {
  const plain = WITHOUT_ARGUMENT.get(positionals.join(" "));
  if (plain?.paged) return plain.create(options);

  const name = positionals.slice(0, 2).join(" ");
  const withArgument = WITH_ARGUMENT.get(name);
  if (!plain && !withArgument) return undefined;
  if (options.limit !== undefined || options.offset !== undefined) {
    throw new UsageError("--limit と --offset は list だけで使えます");
  }
  if (plain) return plain.create(options);

  const [value, ...extra] = positionals.slice(2);
  if (!withArgument || value === undefined || extra.length > 0) {
    throw new UsageError(
      `admin ${name} には ${withArgument?.argument} を 1 つ指定してください`,
    );
  }
  return withArgument.create(value);
}
