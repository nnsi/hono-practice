import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { afterEach, describe, expect, it } from "vitest";

const guardPath = path.resolve("scripts/check-hardcoded-japanese.js");
const typeScriptDirs = [
  "apps/mobile/src",
  "apps/mobile/app",
  "apps/frontend/src",
  "packages/domain",
  "packages/frontend-shared",
];
const swiftDir = "apps/mobile/targets/widget";
const androidDir = "apps/mobile/modules/timer-widget/android/src/main";
const targetDirs = [...typeScriptDirs, swiftDir, androidDir];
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
  it.each(typeScriptDirs)("%s の直書きをファイルと行つきで報告する", (dir) => {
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
    "packages/domain/a.test.ts",
    "packages/frontend-shared/__tests__/helper.ts",
    "packages/i18n/a.ts",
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

describe("check-hardcoded-japanese のネイティブウィジェット", () => {
  // $N は差し込みの中身 (lint の noTemplateCurlyInString を避けて組み立てる)
  const swiftFile = `${swiftDir}/Bad.swift`;
  const kotlinFile = `${androidDir}/java/com/actiko/widget/Bad.kt`;
  const xmlFile = `${androidDir}/res/layout/bad.xml`;

  it.each([
    [
      "Swift の文字列",
      swiftFile,
      'let a = 1\nText("一時停止")\n',
      2,
      "一時停止",
    ],
    [
      "Swift の差し込みつきの文字列",
      swiftFile,
      'let a = "「\\(name("x"))」を記録"\n',
      1,
      '「\\(name("x"))」を記録',
    ],
    [
      "Swift の複数行の文字列",
      swiftFile,
      'let a = """\n  Pro\n  プラン\n  """\n',
      3,
      "Pro プラン",
    ],
    ["Swift の raw 文字列", swiftFile, 'let a = #"保存 "x""#\n', 1, '保存 "x"'],
    [
      "Swift の \\u{} エスケープ",
      swiftFile,
      'let a = "\\u{4FDD}"\n',
      1,
      "\\u{4FDD}",
    ],
    [
      "Swift の // を含む文字列",
      swiftFile,
      'let a = "https://example.com 保存"\n',
      1,
      "https://example.com 保存",
    ],
    [
      "Kotlin の文字列",
      kotlinFile,
      'val a = 1\nToast.makeText(this, "記録に失敗しました", 1)\n',
      2,
      "記録に失敗しました",
    ],
    [
      "Kotlin の差し込みつきの文字列",
      kotlinFile,
      'val a = "「$N」を記録 $debug"\n',
      1,
      "「$N」を記録 $debug",
    ],
    [
      "Kotlin の \\u エスケープ",
      kotlinFile,
      'val a = "Pro\\u306B"\n',
      1,
      "Pro\\u306B",
    ],
    [
      "Kotlin の raw 文字列",
      kotlinFile,
      'val a = """\n  a\\\n  保存\n"""\n',
      3,
      "a\\ 保存",
    ],
    [
      "Kotlin の文字リテラルの後ろ",
      kotlinFile,
      'val q = \'"\'; val a = "分"\n',
      1,
      "分",
    ],
    [
      "XML の属性",
      xmlFile,
      '<LinearLayout>\n  <TextView android:text="活動を選択" />\n</LinearLayout>\n',
      2,
      "活動を選択",
    ],
    [
      "XML の要素の文言",
      xmlFile,
      '<resources>\n<string name="a">保存</string>\n</resources>\n',
      2,
      "保存",
    ],
    [
      "XML の文字参照",
      xmlFile,
      '<TextView android:text="Pro&#x306B;" />\n',
      1,
      "Pro&#x306B;",
    ],
  ])("%s をファイルと行つきで報告する", (_name, file, code, line, text) => {
    const result = runGuard({
      [file]: code.replaceAll("$N", "$" + '{result.name("x")}'),
    });
    expect(result.exitCode).toBe(1);
    expect(result.output).toContain(
      `- ${file}:${line} 「${text.replaceAll("$N", "$" + '{result.name("x")}')}」`,
    );
  });

  it("Swift・Kotlin・XML のコメントの日本語では失敗しない", () => {
    const code = [
      "// 行コメント",
      "/// ドキュメントコメント",
      "/* ブロック",
      '   "コメントの中の文字列"',
      "   /* 入れ子 */ まだコメント */",
      'val a = "x" // 行末のコメント "保存"',
      'val b = "y /* x" /* 途中 */ + "z"',
    ].join("\n");
    const result = runGuard({
      [`${swiftDir}/Good.swift`]: code.replaceAll("val ", "let "),
      [`${androidDir}/java/com/actiko/widget/Good.kt`]: code,
      [`${androidDir}/res/layout/good.xml`]: [
        '<?xml version="1.0" encoding="utf-8"?>',
        "<!-- 一行のコメント -->",
        "<LinearLayout>",
        "  <!--",
        '    <TextView android:text="コメントにした要素" />',
        "  -->",
        '  <TextView android:text="Select" />',
        "</LinearLayout>",
      ].join("\n"),
    });
    expect(result).toEqual(passed);
  });

  it.each([
    `${swiftDir}/build/Generated.swift`,
    `${androidDir}/build/generated/Bad.kt`,
    "apps/mobile/modules/timer-widget/android/build/intermediates/res/bad.xml",
    "apps/mobile/modules/timer-widget/android/src/test/java/BadTest.kt",
    `${swiftDir}/Info.plist`,
    `${androidDir}/Bad.swift`,
    "apps/mobile/src/Bad.kt",
  ])("生成物・テスト・対象外の %s では失敗しない", (file) => {
    const contents = file.endsWith(".xml")
      ? '<TextView android:text="保存" />'
      : 'let a = "保存"';
    expect(runGuard({ [file]: contents })).toEqual(passed);
  });

  it("ネイティブのファイルも除外一覧に書ける", () => {
    const files = {
      [swiftFile]: 'let a = "時"\nlet b = "記録する"\n',
      [kotlinFile]: 'val a = "\\u6642"\n',
      [xmlFile]: '<TextView android:text="活動を選択" />\n',
    };
    const reason = "native の再 build が要る";
    const exclusions = [
      { file: swiftFile, texts: ["時"], reason: "単位の照合" },
      { file: kotlinFile, texts: ["\\u6642"], reason: "単位の照合" },
      { file: xmlFile, reason },
    ];

    const partial = runGuard(files, exclusions);
    expect(partial.exitCode).toBe(1);
    expect(partial.output).toContain(`- ${swiftFile}:2 「記録する」`);
    expect(partial.output).not.toContain(kotlinFile);
    expect(partial.output).not.toContain(xmlFile);

    expect(
      runGuard(files, [...exclusions, { file: swiftFile, reason }]),
    ).toEqual(passed);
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
