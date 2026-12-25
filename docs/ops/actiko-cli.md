# actiko CLI

運用の操作をターミナルから行うための CLI。入口は `pnpm actiko`、実装は `scripts/actiko-cli/`。
この文書は管理画面の操作 (`admin`) を扱う。stg への OTA 配信 (`ota`) は `docs/ops/mobile-ota.md` を参照。
設計の理由は `docs/adr/20261225_admin_cli_login.md` を参照。

## コマンド

```sh
pnpm actiko admin login  --env <local|stg|production>
pnpm actiko admin whoami --env <local|stg|production>
pnpm actiko admin logout --env <local|stg|production>
```

`--env` は必須で、既定値はない。

- `local`: backend の dev-login を使う。`NODE_ENV=development` の backend を先に起動しておく。
- `stg` / `production`: ブラウザで管理画面が開く。環境とアカウントを確かめて「CLI に許可」を押す。ブラウザは CLI と同じ端末で開く (戻り先が `127.0.0.1` のため)。

セッションは 1 時間で切れる。切れたら `admin login` をやり直す。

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

`scripts/actiko-cli/admin/commands.ts` の `requireAdminApiClient(environment, context)` で API クライアントを得て、`request(path, zodSchema, options)` を呼ぶ。cookie の付与、401 の案内、エラーの終了コードはここで処理される。
