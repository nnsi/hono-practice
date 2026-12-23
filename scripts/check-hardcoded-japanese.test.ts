import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { afterEach, describe, expect, it } from "vitest";

const guardPath = path.resolve("scripts/check-hardcoded-japanese.js");
const targetDirs = ["apps/mobile/src", "apps/mobile/app", "apps/frontend/src"];
const temporaryDirectories: string[] = [];

type Exclusion = { file: string; texts?: string[]; reason?: string };

function runGuard(files: Record<string, string>, exclusions: Exclusion[] = []) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "hardcoded-japanese-"));
  temporaryDirectories.push(root);
  for (const dir of targetDirs) {
    fs.mkdirSync(path.join(root, dir), { recursive: true });
  }
  const allFiles = {
    ...files,
    "scripts/hardcoded-japanese-exclusions.json": JSON.stringify(exclusions),
  };
  for (const [relativePath, contents] of Object.entries(allFiles)) {
    const filePath = path.join(root, relativePath);
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    fs.writeFileSync(filePath, contents, "utf8");
  }
  const result = spawnSync(process.execPath, [guardPath], {
    cwd: root,
    encoding: "utf8",
  });
  return { exitCode: result.status, output: result.stdout + result.stderr };
}

const passed = { exitCode: 0, output: "" };

afterEach(() => {
  for (const directory of temporaryDirectories.splice(0)) {
    fs.rmSync(directory, { force: true, recursive: true });
  }
});

describe("check-hardcoded-japanese", () => {
  it.each(targetDirs)("%s の直書きをファイルと行つきで報告する", (dir) => {
    const result = runGuard({
      [`${dir}/nested/Bad.tsx`]: 'const a = 1;\nconst b = "保存";\n',
    });

    expect(result.exitCode).toBe(1);
    expect(result.output).toContain(`- ${dir}/nested/Bad.tsx:2 「保存」`);
    expect(result.output).toContain("packages/i18n/locales/ja/");
    expect(result.output).toContain("useTranslation(");
  });

  it.each([
    ["ひらがな", 'const a = "する";'],
    ["カタカナ", "const a = 'タスク';"],
    ["半角カタカナ", "const a = 'ﾀｽｸ';"],
    ["漢字", 'const a = "件";'],
    ["エスケープ", 'const a = "\\u4fdd\\u5b58";'],
    ["テンプレート", "const a = `保存`;"],
    ["テンプレートの先頭", "const a = `残り$N`;"],
    ["テンプレートの途中", "const a = `$N件中$N`;"],
    ["テンプレートの末尾", "const a = `$N件`;"],
    ["JSX の文言", "const a = <p>保存</p>;"],
    ["JSX の属性", 'const a = <p title="保存" />;'],
    ["JSX の式", 'const a = <p>{ok ? "保存" : "x"}</p>;'],
    ["// を含む文字列", 'const a = "https://example.com 保存";'],
    ["コメントの後ろの文字列", 'const a = /* x */ "保存";'],
  ])("%s を違反にする", (_name, code) => {
    // $N は差し込み (lint の noTemplateCurlyInString を避けて組み立てる)
    const contents = code.replaceAll("$N", "$" + "{n}");
    const result = runGuard({ "apps/mobile/src/Bad.tsx": contents });
    expect(result.exitCode).toBe(1);
    expect(result.output).toContain("- apps/mobile/src/Bad.tsx:1 ");
  });

  it("複数行の JSX では、日本語が出る行を報告する", () => {
    const result = runGuard({
      "apps/frontend/src/Bad.tsx":
        "const a = (\n  <p>\n    Premium\n    プラン\n  </p>\n);\n",
    });
    expect(result.output).toContain(
      "- apps/frontend/src/Bad.tsx:4 「Premium プラン」",
    );
  });

  it("コメントの日本語では失敗しない", () => {
    const result = runGuard({
      "apps/mobile/src/Good.tsx": [
        "// 行コメント",
        "/**",
        " * 複数行の",
        '   "先頭に * が無い行"',
        " */",
        "const a = 1; // 行末のコメント",
        "const b = a /* 途中 */ + 1;",
        "const c = <p>{/* JSX のコメント */}{a /* 式の中 */}</p>;",
      ].join("\n"),
    });
    expect(result).toEqual(passed);
  });

  it.each([
    "apps/mobile/src/a.test.ts",
    "apps/mobile/src/a.ios.test.tsx",
    "apps/frontend/src/a.spec.ts",
    "apps/frontend/src/__tests__/helper.ts",
    "apps/frontend/src/routeTree.gen.ts",
    "apps/frontend/src/data.generated.ts",
    "apps/backend/a.ts",
  ])("テスト・自動生成・対象外の %s では失敗しない", (file) => {
    expect(runGuard({ [file]: 'const a = "保存";' })).toEqual(passed);
  });

  it("日本語を含まない文言では失敗しない", () => {
    const result = runGuard({
      "apps/mobile/src/Good.tsx": 'const a = <p title="→ ¥1">{t("save")}</p>;',
    });
    expect(result).toEqual(passed);
  });
});

describe("check-hardcoded-japanese の除外一覧", () => {
  const file = "apps/mobile/src/Menu.tsx";
  const reason = "言語名";

  it("texts が無ければファイル全体を、あればその文字列だけを許可する", () => {
    const files = { [file]: 'const a = "日本語";\nconst b = "保存";' };

    expect(runGuard(files, [{ file, reason }])).toEqual(passed);

    const partial = runGuard(files, [{ file, texts: ["日本語"], reason }]);
    expect(partial.exitCode).toBe(1);
    expect(partial.output).toContain(`- ${file}:2 「保存」`);
    expect(partial.output).not.toContain("「日本語」");
  });

  it("同じファイルに理由の違う項目を分けて書ける", () => {
    const result = runGuard(
      { [file]: 'const a = "日本語";\nconst b = "時刻";' },
      [
        { file, texts: ["日本語"], reason },
        { file, texts: ["時刻"], reason: "列名" },
      ],
    );
    expect(result).toEqual(passed);
  });

  it.each([
    ["直書きが無くなった", { [file]: 'const a = "x";' }],
    ["ファイルが無くなった", {}],
  ])("%s項目を消すように知らせて失敗する", (_name, files) => {
    const result = runGuard(files, [{ file, reason }]);
    expect(result.exitCode).toBe(1);
    expect(result.output).toContain(`- ${file}: 除外に当たる直書きがもう`);
  });

  it("texts の一部だけが無くなったときも知らせて失敗する", () => {
    const result = runGuard({ [file]: 'const a = "時";' }, [
      { file, texts: ["時", "分"], reason },
    ]);
    expect(result.exitCode).toBe(1);
    expect(result.output).toContain(`- ${file}: 「分」はもうありません`);
  });

  it.each([undefined, " "])("理由が %j の項目があると失敗する", (empty) => {
    const result = runGuard({ [file]: 'const a = "日本語";' }, [
      { file, reason: empty },
    ]);
    expect(result.exitCode).toBe(1);
    expect(result.output).toContain(`- ${file}: reason に`);
  });
});
