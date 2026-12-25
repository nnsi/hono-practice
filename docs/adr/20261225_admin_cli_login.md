# CLI からの管理者ログイン

## ステータス

決定

## コンテキスト

管理画面でできることを CLI でもできるようにする。`/admin` の API は `admin_session` cookie の DB セッションを確かめるが、セッションを作れるのはブラウザの Google ログインと development 限定の dev-login だけで、stg / production では CLI がセッションを得られない。

管理者認証の元の ADR (`20260329_admin_authentication.md`) は現状と次の点が違う。この ADR は現状を前提にする。

| | 元の ADR | 現状 |
|---|---|---|
| セッション | JWT (`role: "admin"`) | DB (`admin_session`) に保存する不透明トークン。DB にはハッシュだけを置き、失効できる |
| 有効期限 | 8 時間 | 1 時間 (`ADMIN_SESSION_TTL_MS`) |
| 受け渡し | JWT | HttpOnly cookie。Bearer の JWT は `NODE_ENV=test` のときだけ通る |

Google の ID トークン検証と `ADMIN_ALLOWED_EMAILS` による許可は変わっていない。

## 決定事項

### ブラウザで承認し、1 回限りのコードをローカルの待ち受けに返す (PKCE つき)

1. CLI が `code_verifier` と `state` を作り、`127.0.0.1` の空きポートで待ち受け、管理画面の `/cli-login` を開く。
2. 管理画面は環境・接続先・ログイン中のメールを示す。「CLI に許可」を押したときだけ `POST /admin/auth/cli-code` を呼ぶ。
3. ブラウザは `http://127.0.0.1:<port>/callback` に戻る。ホストは固定で、URL から受け取るのは検証した port だけ。
4. CLI は `state` を照合し、`POST /admin/auth/cli-token` でコードと `code_verifier` をセッションに換える。

既存の Google ログインと許可メールをそのまま使えるため、新しい OAuth クライアントも長期の秘密情報も要らない。

### コードの扱い

- 60 秒で切れる。DB (`admin_cli_login_code`) にはハッシュだけを保存し、`code_challenge` とメールを結び付ける。
- 期限・未使用・PKCE の確認と消費を 1 つの条件つき UPDATE で行い、同時に交換されても 1 回だけ成功させる。
- 失敗の理由 (期限切れ・使用済み・verifier の不一致) は区別せず 401 を返す。
- `cli-code` は有効なセッションと、管理画面の Origin を必須にする。ほかの管理者 API と違い、Origin の無い要求も拒否する。
- `cli-token` は未認証で呼べるため、`/auth/login` と同じレート制限をかける。制限は IP ごとに `/auth/login` などと共有する。

### セッションの扱い

- 交換で作るのは既存の `admin_session` で、有効期限 1 時間と許可メールの確認も同じ。`adminAuthMiddleware` が受け付ける認証の種類は増やさない。
- CLI 用のセッションには `issued_for_cli` を付け、これでは `cli-code` を呼べないようにする。Origin は CLI からは偽装できるので、この制限が無いと、漏れたトークンで新しいセッションを作り続けて 1 時間の期限を無意味にできる。
- トークンはリポジトリの外に権限 0600 で保存し、表示しない。

## 却下した案

- Bearer の JWT を stg / production でも受け付ける: 失効できない認証の種類が増える。
- 管理者用の長期 API キー: 漏れたときの影響が 1 時間で収まらない。
- Google OAuth のデスクトップ用クライアントを登録する: 環境ごとの登録と設定が増え、許可の判定も二重になる。
- ブラウザの cookie を手で写す: HttpOnly の保護を利用者の手で外すことになる。

## 結果

- CLI の利用者は 1 時間ごとに再ログインする。
- ブラウザと CLI が同じ端末にある必要がある。SSH 先などでは使えない。
- ブラウザのログアウトと CLI のログアウトは独立している。両方を切るにはそれぞれで行う。
- 期限切れのコードの行は残る。1 ログインにつき 1 行なので、定期削除は設けていない。

## 備考

使い方と接続先の設定は `docs/ops/actiko-cli.md`。
