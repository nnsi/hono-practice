#!/usr/bin/env node
/**
 * Hardcoded Japanese guard (apps/mobile, apps/frontend, 共有パッケージ, ネイティブウィジェット)
 *
 * 文字列リテラル・テンプレートリテラル・JSX の文言に直書きされた日本語を禁止する。
 * packages/i18n の型が守るのは t() に渡すキーだけで、t() を通していない文言は見つからない。
 * コメントを誤検出しないように、TypeScript は構文木で、Swift・Kotlin・XML は
 * コメントと文字列を切り分ける簡易な字句解析で見る。
 *
 * 翻訳しない文字列は scripts/hardcoded-japanese-exclusions.json に理由つきで書く。
 *   - file: 対象ファイル
 *   - texts: 許可する文字列 (前後の空白を除いた完全一致)。省略するとファイル全体を許可する
 *   - reason: 翻訳しない理由
 * 使われなくなった除外は違反として報告する。
 */
import { readFileSync, readdirSync } from "node:fs";
import { join, relative } from "node:path";

import ts from "typescript";

const ROOT = process.cwd();

const EXCLUSIONS_FILE = "scripts/hardcoded-japanese-exclusions.json";

const JAPANESE =
  /[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Han}]/u;
const SKIP_FILE = /\.(?:test|spec|gen|generated)\.tsx?$/;

function walk(dir, isTarget, skipDirs) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const fullPath = join(dir, entry.name);
    if (entry.isDirectory()) {
      return skipDirs.includes(entry.name)
        ? []
        : walk(fullPath, isTarget, skipDirs);
    }
    return isTarget(entry.name) ? [fullPath] : [];
  });
}

function isTextNode(node) {
  return (
    ts.isStringLiteralLike(node) ||
    ts.isJsxText(node) ||
    ts.isTemplateHead(node) ||
    ts.isTemplateMiddleOrTemplateTail(node)
  );
}

function findInTypeScript(filePath, text) {
  const source = ts.createSourceFile(
    filePath,
    text,
    ts.ScriptTarget.Latest,
    false,
    filePath.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
  );
  const found = [];
  const visit = (node) => {
    if (isTextNode(node) && JAPANESE.test(node.text)) {
      // 複数行の文言は、日本語が最初に出る行を指す (\u エスケープなら先頭の行)
      const start = node.getStart(source);
      const offset = source.text.slice(start, node.end).search(JAPANESE);
      const position = start + Math.max(offset, 0);
      const line = source.getLineAndCharacterOfPosition(position).line + 1;
      found.push({ line, text: node.text.trim() });
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return found;
}

// --- Swift・Kotlin・XML -------------------------------------------------
// 構文木を作らず、コメントを読み飛ばして文字列だけを取り出す。
// 差し込み (\(...) や ${...}) を含む文字列は、差し込みごと 1 つの文字列として扱う。

const SWIFT = { rawStrings: true, charLiterals: false, open: "(", close: ")" };
const KOTLIN = { rawStrings: false, charLiterals: true, open: "{", close: "}" };

function indexOrEnd(text, search, from) {
  const index = text.indexOf(search, from);
  return index === -1 ? text.length : index;
}

/** 入れ子にできるブロックコメントの終わりの位置を返す */
function skipBlockComment(text, start) {
  let depth = 0;
  let i = start;
  while (i < text.length) {
    if (text.startsWith("/*", i)) {
      depth++;
      i += 2;
    } else if (text.startsWith("*/", i)) {
      depth--;
      i += 2;
      if (depth === 0) return i;
    } else {
      i++;
    }
  }
  return i;
}

/** start にある文字列リテラル ("..."、"""..."""、Swift の #"..."#) を読む */
function readString(text, start, lang) {
  let i = start;
  while (text[i] === "#") i++;
  const hashes = "#".repeat(i - start);
  const quote = text.startsWith('"""', i) ? '"""' : '"';
  const closer = quote + hashes;
  const escape = `\\${hashes}`;
  const interpolation = lang === SWIFT ? `${escape}(` : "$" + "{";
  // Kotlin の """...""" はエスケープを解釈しない
  const hasEscapes = !(lang === KOTLIN && quote === '"""');
  const contentStart = i + quote.length;
  i = contentStart;
  while (i < text.length) {
    if (text.startsWith(closer, i)) {
      return { contentStart, contentEnd: i, end: i + closer.length };
    }
    if (text.startsWith(interpolation, i)) {
      i = scanCode(text, i + interpolation.length, lang, true);
    } else if (hasEscapes && text.startsWith(escape, i)) {
      i += escape.length + 1;
    } else if (quote === '"' && text[i] === "\n") {
      break; // 閉じていない文字列は行末で打ち切る
    } else {
      i++;
    }
  }
  return { contentStart, contentEnd: i, end: i };
}

/**
 * コードを読み進め、文字列リテラルごとに onString(開始位置, 中身) を呼ぶ。
 * inInterpolation のときは、差し込みを閉じる括弧の次の位置で戻る。
 */
function scanCode(text, start, lang, inInterpolation, onString) {
  let depth = 0;
  let i = start;
  while (i < text.length) {
    const char = text[i];
    if (text.startsWith("//", i)) {
      i = indexOrEnd(text, "\n", i);
    } else if (text.startsWith("/*", i)) {
      i = skipBlockComment(text, i);
    } else if (
      char === '"' ||
      (lang.rawStrings && char === "#" && /^#+"/.test(text.slice(i, i + 8)))
    ) {
      const string = readString(text, i, lang);
      onString?.(
        string.contentStart,
        text.slice(string.contentStart, string.contentEnd),
      );
      i = string.end;
    } else if (lang.charLiterals && char === "'") {
      const literal = /^'(?:\\u[0-9a-fA-F]{4}|\\.|[^'\\\n])'/.exec(
        text.slice(i, i + 8),
      );
      if (literal) onString?.(i + 1, literal[0].slice(1, -1));
      i += literal ? literal[0].length : 1;
    } else {
      if (inInterpolation && char === lang.open) depth++;
      if (inInterpolation && char === lang.close) {
        if (depth === 0) return i + 1;
        depth--;
      }
      i++;
    }
  }
  return i;
}

/** XML の属性値と要素の文言ごとに onString(開始位置, 中身) を呼ぶ。コメントは読み飛ばす */
function scanXml(text, onString) {
  let i = 0;
  while (i < text.length) {
    if (text.startsWith("<!--", i)) {
      i = indexOrEnd(text, "-->", i) + 3;
    } else if (text.startsWith("<![CDATA[", i)) {
      const end = indexOrEnd(text, "]]>", i);
      onString(i + 9, text.slice(i + 9, end));
      i = end + 3;
    } else if (text.startsWith("<?", i) || text.startsWith("<!", i)) {
      i = indexOrEnd(text, ">", i) + 1;
    } else if (text[i] === "<") {
      i++;
      while (i < text.length && text[i] !== ">") {
        const quote = text[i];
        if (quote === '"' || quote === "'") {
          const end = indexOrEnd(text, quote, i + 1);
          onString(i + 1, text.slice(i + 1, end));
          i = end;
        }
        i++;
      }
      i++;
    } else {
      const end = indexOrEnd(text, "<", i);
      onString(i, text.slice(i, end));
      i = end;
    }
  }
}

/** \u{4FDD} (Swift)・\u4fdd (Kotlin)・&#x4fdd; (XML) で書かれた文字を戻す */
function decodeEscapes(text) {
  return text.replace(
    /\\u\{([0-9a-fA-F]{1,8})\}|\\u([0-9a-fA-F]{4})|&#x([0-9a-fA-F]{1,8});|&#([0-9]{1,8});/g,
    (match, swift, kotlin, xmlHex, xmlDecimal) => {
      const hex = swift ?? kotlin ?? xmlHex;
      const codePoint = hex ? Number.parseInt(hex, 16) : Number(xmlDecimal);
      return codePoint <= 0x10ffff ? String.fromCodePoint(codePoint) : match;
    },
  );
}

function findWithScanner(scan) {
  return (_filePath, text) => {
    const found = [];
    scan(text, (start, raw) => {
      if (!JAPANESE.test(decodeEscapes(raw))) return;
      // 複数行の文言は、日本語が最初に出る行を指す (エスケープなら先頭の行)
      const position = start + Math.max(raw.search(JAPANESE), 0);
      const line = text.slice(0, position).split("\n").length;
      found.push({ line, text: raw.trim() });
    });
    return found;
  };
}

const findInSwift = findWithScanner((text, onString) =>
  scanCode(text, 0, SWIFT, false, onString),
);
const findInKotlin = findWithScanner((text, onString) =>
  scanCode(text, 0, KOTLIN, false, onString),
);
const findInXml = findWithScanner(scanXml);

// --- 対象 ---------------------------------------------------------------

const TYPESCRIPT_SKIP_DIRS = ["node_modules", "__tests__"];
// ネイティブは build/ などの生成物を見ない (src/test は対象フォルダの外)
const NATIVE_SKIP_DIRS = ["node_modules", "build", ".gradle", ".cxx"];

const TARGETS = [
  {
    dirs: [
      "apps/mobile/src",
      "apps/mobile/app",
      "apps/frontend/src",
      "packages/domain",
      "packages/frontend-shared",
    ],
    skipDirs: TYPESCRIPT_SKIP_DIRS,
    finders: [
      [(name) => /\.tsx?$/.test(name) && !SKIP_FILE.test(name), findInTypeScript],
    ],
  },
  {
    dirs: ["apps/mobile/targets/widget"],
    skipDirs: NATIVE_SKIP_DIRS,
    finders: [[(name) => name.endsWith(".swift"), findInSwift]],
  },
  {
    dirs: ["apps/mobile/modules/timer-widget/android/src/main"],
    skipDirs: NATIVE_SKIP_DIRS,
    finders: [
      [(name) => name.endsWith(".kt"), findInKotlin],
      [(name) => name.endsWith(".xml"), findInXml],
    ],
  },
];

function findJapanese({ dirs, skipDirs, finders }) {
  const finderOf = (name) => finders.find(([matches]) => matches(name))?.[1];
  return dirs
    .flatMap((dir) =>
      walk(join(ROOT, dir), (name) => Boolean(finderOf(name)), skipDirs),
    )
    .flatMap((filePath) => {
      const file = relative(ROOT, filePath).replace(/\\/g, "/");
      return finderOf(filePath)(filePath, readFileSync(filePath, "utf8")).map(
        (found) => ({ file, ...found }),
      );
    });
}

function preview(text) {
  const oneLine = text.replace(/\s+/g, " ");
  return oneLine.length > 40 ? `${oneLine.slice(0, 40)}…` : oneLine;
}

const exclusions = JSON.parse(
  readFileSync(join(ROOT, EXCLUSIONS_FILE), "utf8"),
).map((exclusion) => ({ ...exclusion, usedTexts: new Set() }));

const violations = TARGETS.flatMap(findJapanese).filter(({ file, text }) => {
  const exclusion = exclusions.find(
    (e) => e.file === file && (!e.texts || e.texts.includes(text)),
  );
  exclusion?.usedTexts.add(text);
  return !exclusion;
});

const exclusionErrors = exclusions.flatMap(
  ({ file, texts, reason, usedTexts }) => {
    const errors = [];
    if (typeof reason !== "string" || !reason.trim()) {
      errors.push(`${file}: reason に翻訳しない理由を書いてください。`);
    }
    if (usedTexts.size === 0) {
      errors.push(
        `${file}: 除外に当たる直書きがもうありません。この項目を消してください。`,
      );
    } else {
      for (const text of texts ?? []) {
        if (usedTexts.has(text)) continue;
        errors.push(
          `${file}: 「${preview(text)}」はもうありません。texts から消してください。`,
        );
      }
    }
    return errors;
  },
);

if (violations.length > 0) {
  console.error("Hardcoded Japanese violations detected:");
  for (const { file, line, text } of violations) {
    console.error(`- ${file}:${line} 「${preview(text)}」`);
  }
  console.error(
    `
翻訳キーに置き換える方法:
  1. packages/i18n/locales/ja/<namespace>.json と en/<namespace>.json の両方に同じキーを足す
  2. コンポーネントでは const { t } = useTranslation("<namespace>") の t("<key>")、
     それ以外では i18next.t("<namespace>:<key>") を使う (どちらも @packages/i18n)
     packages/domain は i18n に依存しないので、文言を引数で受け取るか呼び出し側で訳す
画面の文言ではなく翻訳できない文字列は、${EXCLUSIONS_FILE} に理由つきで足す。
ネイティブウィジェット (Swift・Kotlin・XML) は packages/i18n を使えない。翻訳するまでは同じ一覧に理由つきで足す。`,
  );
}

if (exclusionErrors.length > 0) {
  console.error(`${EXCLUSIONS_FILE} の問題:`);
  for (const error of exclusionErrors) console.error(`- ${error}`);
}

if (violations.length > 0 || exclusionErrors.length > 0) process.exit(1);
