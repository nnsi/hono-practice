#!/usr/bin/env node
/**
 * Tailwind color opacity guard (apps/mobile, apps/frontend)
 *
 * `dark:bg-blue-900/200` のように不透明度が 100 を超える色指定を禁止する。
 * Tailwind は該当するクラスを生成せず黙って無視するため、型チェックや biome では見つからない。
 * 過去に一括置換で `bg-blue-500` が `bg-blue-50 dark:bg-blue-900/20` + `0` に壊れた。
 */
import { readFileSync, readdirSync } from "node:fs";
import { join, relative } from "node:path";

const ROOT = process.cwd();

const TARGET_DIRS = ["apps/mobile/src", "apps/mobile/app", "apps/frontend/src"];

const MAX_OPACITY = 100;

// 色を取る utility + 色名 (または [#hex] などの任意値) + /不透明度。
// `text-sm/120` のような文字サイズ + 行の高さは色ではないので除く。
const COLOR_WITH_OPACITY =
  /(?<![\w/.-])(?:bg|text|border(?:-[xytrblse])?|divide|outline|ring(?:-offset)?|shadow|fill|stroke|accent|caret|decoration|placeholder|from|via|to)-(?!(?:xs|sm|base|lg|\d*xl)\/)(?:\[[^\]\s]+\]|[a-z][a-z0-9-]*)\/(\d+(?:\.\d+)?)(?![\w/])/g;

function walk(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const fullPath = join(dir, entry.name);
    if (entry.isDirectory()) {
      return entry.name === "node_modules" ? [] : walk(fullPath);
    }
    return /\.(ts|tsx|js|jsx|css)$/.test(entry.name) ? [fullPath] : [];
  });
}

const violations = [];

for (const filePath of TARGET_DIRS.flatMap((dir) => walk(join(ROOT, dir)))) {
  const file = relative(ROOT, filePath).replace(/\\/g, "/");
  readFileSync(filePath, "utf8")
    .split("\n")
    .forEach((line, index) => {
      for (const match of line.matchAll(COLOR_WITH_OPACITY)) {
        if (Number(match[1]) <= MAX_OPACITY) continue;
        violations.push({ file, line: index + 1, className: match[0] });
      }
    });
}

if (violations.length > 0) {
  console.error("Color opacity rule violations detected:");
  for (const v of violations) {
    console.error(
      `- ${v.file}:${v.line} \`${v.className}\` — 不透明度は 0〜${MAX_OPACITY} で指定してください。`,
    );
  }
  process.exit(1);
}
