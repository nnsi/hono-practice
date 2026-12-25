// 本文などは未ログインの利用者も送れる。端末を操作する文字や、並びを偽る文字を取り除く
const UNSAFE_CHARACTERS =
  /(?![\n\t])\p{Cc}|[\u200e\u200f\u202a-\u202e\u2066-\u2069]/gu;
const WIDE_CHARACTER =
  /[\u1100-\u115f\u2e80-\ua4cf\uac00-\ud7a3\uf900-\ufaff\ufe30-\ufe6f\uff00-\uff60\uffe0-\uffe6]|\p{Extended_Pictographic}/u;

/** 改行を残して、複数行の文を表示できる形にする */
export function formatText(value: string): string {
  return value.replaceAll("\r\n", "\n").replace(UNSAFE_CHARACTERS, "");
}

/** 1 行に収める。空なら "-" */
export function formatLine(value: string | null, maxLength?: number): string {
  const characters = [
    ...formatText(value ?? "")
      .replace(/\s+/g, " ")
      .trim(),
  ];
  if (characters.length === 0) return "-";
  return maxLength !== undefined && characters.length > maxLength
    ? `${characters.slice(0, maxLength).join("")}…`
    : characters.join("");
}

function parseTimestamp(value: string): Date {
  // Analytics Engine の時刻は時差の表記が無い UTC
  return new Date(
    /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}(\.\d+)?$/.test(value)
      ? `${value.replace(" ", "T")}Z`
      : value,
  );
}

/** 端末のタイムゾーンの日付。読めない値はそのまま出す */
export function formatDate(value: string): string {
  const date = parseTimestamp(value);
  if (Number.isNaN(date.getTime())) return formatLine(value);
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("/");
}

/** 端末のタイムゾーンの日時。読めない値はそのまま出す */
export function formatDateTime(value: string): string {
  const date = parseTimestamp(value);
  if (Number.isNaN(date.getTime())) return formatLine(value);
  const time = [date.getHours(), date.getMinutes(), date.getSeconds()]
    .map((part) => String(part).padStart(2, "0"))
    .join(":");
  return `${formatDate(value)} ${time}`;
}

function displayWidth(value: string): number {
  return [...value].reduce(
    (width, character) => width + (WIDE_CHARACTER.test(character) ? 2 : 1),
    0,
  );
}

/** 列をそろえた表。最後の列は埋めない */
export function formatTable(header: string[], rows: string[][]): string[] {
  const table = [header, ...rows];
  const widths = header.map((_, column) =>
    Math.max(...table.map((row) => displayWidth(row[column]))),
  );
  return table.map((row) =>
    row
      .map((cell, column) =>
        column === row.length - 1
          ? cell
          : cell + " ".repeat(widths[column] - displayWidth(cell)),
      )
      .join("  "),
  );
}
