#!/usr/bin/env node
/**
 * Hardcoded Japanese guard (apps/mobile, apps/frontend)
 *
 * 文字列リテラル・テンプレートリテラル・JSX の文言に直書きされた日本語を禁止する。
 * packages/i18n の型が守るのは t() に渡すキーだけで、t() を通していない文言は見つからない。
 * コメントを誤検出しないように、行の正規表現ではなく TypeScript の構文木で見る。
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

const TARGET_DIRS = ["apps/mobile/src", "apps/mobile/app", "apps/frontend/src"];
const EXCLUSIONS_FILE = "scripts/hardcoded-japanese-exclusions.json";

const JAPANESE =
  /[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Han}]/u;
const SKIP_FILE = /\.(?:test|spec|gen|generated)\.tsx?$/;

function walk(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const fullPath = join(dir, entry.name);
    if (entry.isDirectory()) {
      return ["node_modules", "__tests__"].includes(entry.name)
        ? []
        : walk(fullPath);
    }
    return /\.tsx?$/.test(entry.name) && !SKIP_FILE.test(entry.name)
      ? [fullPath]
      : [];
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

function findJapanese(filePath) {
  const source = ts.createSourceFile(
    filePath,
    readFileSync(filePath, "utf8"),
    ts.ScriptTarget.Latest,
    false,
    filePath.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
  );
  const file = relative(ROOT, filePath).replace(/\\/g, "/");
  const found = [];
  const visit = (node) => {
    if (isTextNode(node) && JAPANESE.test(node.text)) {
      // 複数行の文言は、日本語が最初に出る行を指す (\u エスケープなら先頭の行)
      const start = node.getStart(source);
      const offset = source.text.slice(start, node.end).search(JAPANESE);
      const position = start + Math.max(offset, 0);
      const line = source.getLineAndCharacterOfPosition(position).line + 1;
      found.push({ file, line, text: node.text.trim() });
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return found;
}

function preview(text) {
  const oneLine = text.replace(/\s+/g, " ");
  return oneLine.length > 40 ? `${oneLine.slice(0, 40)}…` : oneLine;
}

const exclusions = JSON.parse(
  readFileSync(join(ROOT, EXCLUSIONS_FILE), "utf8"),
).map((exclusion) => ({ ...exclusion, usedTexts: new Set() }));

const violations = TARGET_DIRS.flatMap((dir) => walk(join(ROOT, dir)))
  .flatMap(findJapanese)
  .filter(({ file, text }) => {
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
画面の文言ではなく翻訳できない文字列は、${EXCLUSIONS_FILE} に理由つきで足す。`,
  );
}

if (exclusionErrors.length > 0) {
  console.error(`${EXCLUSIONS_FILE} の問題:`);
  for (const error of exclusionErrors) console.error(`- ${error}`);
}

if (violations.length > 0 || exclusionErrors.length > 0) process.exit(1);
