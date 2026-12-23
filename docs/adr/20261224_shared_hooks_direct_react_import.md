# 共有フックで React を直接 import する

## ステータス

決定

`docs/adr/20260228_shared_page_hooks.md` と `docs/adr/20260311_recording_mode_system.md` のうち、React のフックを注入する方針だけを置き換える。リポジトリなどの注入とヘッドレスフックの構成は引き継ぐ。

## コンテキスト

`packages/frontend-shared` のフックは、`useState` などを `deps.react` で受け取っていた。`packages/` から `react` を直接 import すると、Metro + pnpm 環境で CJS の初期化問題が起きるとされていたため。

この方式には次の負担があった。

- 両アプリに、React のフックを渡すだけのコードが残る
- `ReactHooks` 型を手で保守する。この型に無い `useRef` や `useSyncExternalStore` は別の引数で渡していた
- 注入するものが React だけのフックまで `createUseXxx` で包む

現在の構成では、`packages/` のファイルからも Mobile アプリと同じ `react` が解決される。

- ルートの `package.json` の `pnpm.overrides` で `react` を 1 つの版に固定している。`packages/frontend-shared` と `apps/mobile` の `node_modules/react` は同じ実体を指す
- `apps/mobile/metro.config.js` の `extraNodeModules` で `react` の解決先をアプリ側に向けている

## 決定事項

- `packages/frontend-shared` のフックは `react` から直接 import する。React のフックを引数で受け取らない
- `ReactHooks` 型は削除する
- リポジトリ、syncEngine、DB の購読、画面遷移、ストレージなど、アプリごとに違うものは引き続き `createUseXxx(deps)` で注入する
- 注入するものが無いフックは `createUseXxx` で包まず、普通のフックとして export する（`useActivityKindEntries`、`useCreateGoalDialog`、`useSyncEngine`、タイマー以外の記録モード）

### Mobile での確認方法

初期化の問題は型チェックや Vitest では見つからない。Metro が作ったバンドルで確かめる。

1. 先に `useTaskQuickAdd` だけを直接 import に変え、Expo web と iOS の dev client で起動してタスクの追加を操作し、iOS / Android をエクスポートした
2. 記録モードのフック、残りのフックの順に広げた
3. すべて変えた状態で、次を確かめた
   - `scripts/mobile-e2e-server.ts` と `expo start --web` で起動してログインし、記録・タスク・目標・統計・ノートの画面を開く
   - `expo export --platform ios` と `expo export --platform android` が通る

手順 3 では iOS / Android の実機・シミュレーターでの起動はしていない。

## 結果

- 両アプリから、React のフックを渡すコードが無くなった
- フックのテストも React を渡さずに書ける
- 画面と動きは変わらない

## 備考

`react` の版の固定や Metro の解決設定を変えるときは、`react` が二重に読み込まれないことを上の方法で確かめる。
