# 共有フックで React を直接 import する

## ステータス

決定

`docs/adr/20260228_shared_page_hooks.md` と `docs/adr/20260311_recording_mode_system.md` のうち、React のフックを注入する方針だけを置き換える。リポジトリなどの注入とヘッドレスフックの構成は引き継ぐ。

## コンテキスト

`packages/frontend-shared` のフックは、`useState` などを `deps.react` で受け取っていた。2026 年 2 月に、`packages/` から `react` を直接 import すると Metro + pnpm 環境で初期化エラーが出たため（`docs/adr/20260228_shared_page_hooks.md`、`docs/diary/20260228.md`）。

この方式には次の負担があった。

- 両アプリに、React のフックを渡すだけのコードが残る
- `ReactHooks` 型を手で保守する。この型に無い `useRef` や `useSyncExternalStore` は別の引数で渡していた
- 注入するものが React だけのフックまで `createUseXxx` で包む

一方で、注入の方針より後に書かれた `packages/frontend-shared/hooks/useNoteListFilter.ts` と `packages/auth-client/react/useAuthController.ts` は `react` を直接 import し、Mobile からも使われていた。ただし、注入が不要になったと確かめた記録は無かった。

そこで、フックを 1 つだけ直接 import に変えて Mobile で確かめ、問題が出なかったので全体に広げた。

### 分かっていること、分かっていないこと

- 現在の構成では、直接 import で初期化エラーは出ない（下の「Mobile での確認」の範囲で）
- 2 月のエラーは再現させていない。なぜ今は出ないのかも切り分けていない
- `react` の解決に関係する現在の設定は次の 2 つ。どちらかがエラーを直したとは確かめていない
  - ルートの `package.json` の `pnpm.overrides` で `react` を 19.2.7 に固定している
  - `apps/mobile/metro.config.js` の `extraNodeModules` で `react` の解決先を `apps/mobile/node_modules/react` に向けている

## 決定事項

- `packages/frontend-shared` のフックは `react` から直接 import する。React のフックを引数で受け取らない
- `ReactHooks` 型は削除する
- リポジトリ、syncEngine、DB の購読、画面遷移、ストレージ、タイマーなど、アプリごとに違うものは引き続き `createUseXxx(deps)` で注入する
- 注入するものが無いフックは `createUseXxx` で包まず、普通のフックとして export する（`useActivityKindEntries`、`useCreateGoalDialog`、`useSyncEngine`、タイマー以外の 5 つの記録モード）。タイマーは `createUseTimerMode` のまま、`useTimer` だけを注入する

## Mobile での確認

初期化の問題は型チェックや Vitest では見つからない。Metro が作ったバンドルと、実際の起動で確かめる。3 段階に分けて広げた。EAS Build と OTA の配信はしていない。依存と Metro の設定は変えていない。

### 1. `useTaskQuickAdd` だけを変えた状態（コミット 4912461d）

**バンドルに入る react の数**

- 方法: `apps/mobile` の `export:release:ios` と `export:release:android`、および `expo export --platform web` を `--source-maps` 付きで実行する。ソースマップの `sources` から `node_modules/react/` のファイルを抜き出し、パッケージの実体パスごとに数える
- 結果: iOS / Android / Expo web のどれも、実体パスは `react@19.2.7` の 1 つだけ。本体は `cjs/react.production.js` が 1 つ。共有フックもバンドルに含まれていた

**Expo web での起動と操作**

- 方法: `EXPO_PUBLIC_API_URL_WEB` をテスト用 API に向けて `expo export --platform web` し、静的配信する。API は `scripts/mobile-e2e-server.ts`（PGlite）。Playwright でログインし、タスクの画面で簡易追加する
- 結果: 追加ボタンと Enter で 1 件ずつ追加でき、一覧に表示された。`POST /users/v2/tasks/sync` は 200 で、API の一覧にも 2 件あった。コンソールのエラーは 0 件

**iOS Simulator の dev client での起動と操作**

- 方法: 2026-09-30 にビルドした dev client を iOS 26.5 の Simulator に入れ、変更後のコードの Metro に接続する。ビルド後の `apps/mobile/package.json` の差分は `hono` だけだった
- 結果: 起動・ログインでき、追加ボタンと Enter で 1 件ずつ追加できた。API の一覧にも 2 件あり、同期も動いた

### 2. 記録モードの 6 つのフックを変えた状態（コミット c2797221）

- `expo export` は iOS / Android とも成功
- Expo web（API はメモリ上の隔離 DB）で 6 つの記録モード（カウンター、タイマー、バイナリ、テンキー、チェック、手動）を開いて記録した。再ログイン後にサーバーから取り直した記録で値を確かめた。コンソールのエラーは 0 件

### 3. 残りのフックを変え、`ReactHooks` 型を消した状態（コミット 298f2cc3）

- `expo export` は iOS / Android とも成功
- Expo web（`scripts/mobile-e2e-server.ts` に接続）でログインし、記録（数量の保存）、統計（月の移動）、ノート（作成して一覧に表示）、タスク（簡易追加）、目標（作成してカードを表示）を操作した。HTTP 4xx / 5xx と未捕捉の例外は無かった
- `pnpm run ci-check` は成功

### 未確認の範囲

- **Android の実行環境での起動**: 未確認。手元の AVD に入っていたのは JS 内蔵の古いビルドだけで、dev client が無かった。Android で確かめたのは、エクスポートの成功と、段階 1 での react の数まで
- **iOS のリリースビルドと実機での起動**: 未確認。iOS で起動を確かめたのは、Simulator の dev client（開発用バンドル）だけ
- **段階 2・3 の状態での iOS / Android の起動**: 未確認。iOS Simulator で起動したのは段階 1 の状態だけ。段階 2・3 で実行したのは Expo web とエクスポート
- **段階 2・3 の状態での react の数**: ソースマップで数えたのは段階 1 だけ。段階 2・3 では依存と Metro の設定を変えていないが、数え直してはいない
- **Web アプリ（`apps/frontend`）のブラウザ操作**: していない。型チェック、テスト、段階 2 での `vite build` で確かめた

## 結果

- 両アプリから、React のフックを渡すコードが無くなった。受け渡しだけだったファイル（両アプリの記録モードの `use*Mode.ts` 5 つずつなど）は削除した
- フックのテストも React を渡さずに書ける
- 画面と動きは変わらない

## 備考

- 2 月のエラーの原因を切り分けていないので、`react` の版の固定（`pnpm.overrides`）や Metro の解決設定（`extraNodeModules`）を変えるとき、Expo SDK や React を上げるときは、上の「1.」の方法で react の数と起動を確かめ直す
- Android の dev client が使える環境では、起動・ログイン・同期・記録画面の保存を確かめると、未確認の範囲を埋められる
