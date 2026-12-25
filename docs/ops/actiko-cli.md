# actiko CLI

運用の操作をターミナルから行うための CLI。入口は `pnpm actiko`、実装は `scripts/actiko-cli/`。
この文書は管理画面の操作 (`admin`) を扱う。stg への OTA 配信 (`ota`) は `docs/ops/mobile-ota.md` を参照。
設計の理由は `docs/adr/20261225_admin_cli_login.md` を参照。

## コマンド

```sh
pnpm actiko admin login  --env <local|stg|production>
pnpm actiko admin whoami --env <local|stg|production>
pnpm actiko admin logout --env <local|stg|production>

pnpm actiko admin users set-subscription <id> --env <local|stg|production> \
  --plan <free|premium> --status <trial|active|paused|cancelled|expired> \
  [--period-start <YYYY-MM-DD|none>] [--period-end <YYYY-MM-DD|none>] [--dry-run] [--json]
pnpm actiko admin users delete <id> --env <local|stg|production> \
  --confirm-login-id <loginId> [--dry-run] [--json]
```

`--env` は必須で、既定値はない。

- `local`: backend の dev-login を使う。`NODE_ENV=development` の backend を先に起動しておく。
- `stg` / `production`: ブラウザで管理画面が開く。環境とアカウントを確かめて「CLI に許可」を押す。ブラウザは CLI と同じ端末で開く (戻り先が `127.0.0.1` のため)。

セッションは 1 時間で切れる。切れたら `admin login` をやり直す。

## ユーザーの操作

`<id>` はユーザー ID (UUID)。どちらのコマンドも、変更の前に対象のユーザーを読んで内容を表示する。

- `--dry-run`: 表示だけして変更しない。
- `--json`: 結果を JSON で標準出力に出す。変更前の表示は標準エラーに出る。`dryRun` が `true` なら変更していない。

### サブスクリプションの変更

```sh
pnpm actiko admin users set-subscription <id> --env stg --plan premium --status active --period-end 2027-01-31 --dry-run
```

`--plan` と `--status` は必須。期間は次のとおり扱う。

| 指定 | 動作 |
|---|---|
| 省略 | 今の値を変えない |
| `YYYY-MM-DD` | その日の 00:00 UTC にする |
| `none` | 値を消す |

- `active` で期間終了が無い、または過ぎていると、有料の機能は使えない。
- 管理画面と同じく、決済元は `admin_manual` になり、決済元の ID は消える。この変更も表示する。
- サブスクリプションが無いユーザーには新しく作る。

### ユーザーの物理削除

```sh
pnpm actiko admin users delete <id> --env stg --confirm-login-id <loginId> --dry-run
```

ユーザーと紐づく全データを消す。取り消せない。`--confirm-login-id` に対象のログイン ID を指定する。無い、または一致しなければ削除しない。確認を飛ばすオプションは無い。削除すると、種類ごとの削除件数を表示する。

### 結果が分からないとき

接続の失敗、時間切れ、サーバーのエラー (5xx) では、変更が済んでいる可能性がある。CLI は自動で再試行しない。再実行の前に `pnpm actiko admin users show <id> --env <環境>` で今の状態を確かめる。

## 接続先の設定

stg / production の URL はリポジトリに置いていない。利用者が環境変数で設定する。https の URL だけを受け付ける (localhost / 127.0.0.1 は http も可)。

| 環境変数 | 値 | 出どころ |
|---|---|---|
| `ACTIKO_STG_API_URL` | stg の API の URL | GitHub Actions の変数 `VITE_API_URL_STG` |
| `ACTIKO_STG_ADMIN_URL` | stg の管理画面の URL | ブラウザで開いている URL。Secret `ADMIN_APP_URL_STG` と同じ値 (Secret は読み出せない) |
| `ACTIKO_PRODUCTION_API_URL` | 本番の API の URL | GitHub Actions の変数 `VITE_API_URL_PROD` |
| `ACTIKO_PRODUCTION_ADMIN_URL` | 本番の管理画面の URL | ブラウザで開いている URL。Secret `ADMIN_APP_URL_PROD` と同じ値 |
| `ACTIKO_LOCAL_API_URL` | 省略可 | 省略時は `apps/backend/.env` の `API_PORT`、無ければ `http://localhost:3456` |

GitHub Actions の変数は `gh variable get VITE_API_URL_STG` で確認できる。

## セッションの保存先

環境ごとに `admin-session.<env>.json` を権限 0600 で作る。

- macOS / Linux: `$XDG_CONFIG_HOME/actiko/`、未設定なら `~/.config/actiko/`
- Windows: `%APPDATA%\actiko\` (0600 は効かず、ユーザープロファイルの ACL に従う)

中身は接続先とセッショントークンで、トークンは画面に表示しない。接続先の設定を変えると、保存済みのトークンは送らずに再ログインを求める。

## 終了コード

| コード | 意味 |
|---|---|
| 0 | 成功 |
| 1 | 失敗 (接続できない、API のエラー、設定の不足など) |
| 2 | 引数の誤り。使い方を表示する |
| 3 | 未ログイン、またはセッションが無効。`admin login` が必要 |

`admin logout` はサーバーで失効できたときだけファイルを消す。失敗したらファイルを残すので、もう一度実行する。

## コマンドを足すとき

`scripts/actiko-cli/admin/apiClient.ts` の `requireAdminApiClient(environment, context)` で API クライアントを得て、`request(path, zodSchema, options)` を呼ぶ。cookie の付与、401 の案内、エラーの終了コードはここで処理される。
