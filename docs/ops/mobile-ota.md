# モバイル OTA Update 運用手順

## 前提

- EAS Update は JS バンドルのみを差し替える（ネイティブ変更は含められない）
- `EXPO_PUBLIC_*` 環境変数は Metro のバンドル時に JS に焼き込まれる。`eas update --environment preview` は、EAS の preview environment に登録された値を取得してバンドルに使う
- `app.config.ts` は `BUNDLE_ID`, `EAS_PROJECT_ID`, `EAS_OWNER`, `APPLE_TEAM_ID` を `process.env` から読む。ローカルではこれらを `apps/mobile/.env` に置く（キーの例は `apps/mobile/.env.example`）

## stg (preview) へ OTA Update を配信する手順

リポジトリのルートで、`pnpm install` 済みかつ EAS にログイン済みの状態で実行する。iOS と Android は 1 回ずつ分けて配信する。

```bash
# 確認だけ行い、配信しない
pnpm actiko ota stg --platform ios --message "変更の要約" --dry-run

# 配信する
pnpm actiko ota stg --platform ios --message "変更の要約"
pnpm actiko ota stg --platform android --message "変更の要約"
```

| オプション | 内容 |
|---|---|
| `--build <EAS build ID>` | 基準にする build。省略時は preview の最新の完了 build。端末に入っている build が最新でない場合に指定する |
| `--env-file <path>` | 環境変数ファイル。省略時は `apps/mobile/.env`、無ければ本体の作業ツリーの同じファイル |
| `--dry-run` | 確認結果を表示して終わる |

このコマンドは次を順に確かめ、どれかで止まれば理由を出して配信せずに終わる。

1. 環境変数ファイルを読める
2. 配信に入る場所（`apps/mobile`、`packages`、`patches`、ルートの依存・設定）に未コミットの変更がない
3. 基準 build と、その commit を特定できる
4. 基準 build と `app.config.ts` の `runtimeVersion` が一致する
5. 基準 build の commit から HEAD までに native 変更がない（判定は `scripts/mobile-ota-safety.js`）
6. EAS Update の利用枠が上限に達しておらず、超過もない

すべて通ると `eas update` を `--clear-cache` 付きで 1 回だけ実行し、Update ID と Dashboard URL を表示する。失敗しても自動では再実行しない。配信が済んでいる可能性もあるので、Dashboard で確認してから再実行する。

native 変更か `runtimeVersion` の不一致で止まった場合、OTA では配信できない。新しい native build が必要になる（`docs/ops/mobile.md`）。

環境変数の値は表示しない。ただし Dashboard URL には、EAS が返したアカウント名（`EAS_OWNER` と同じ）が含まれる。

このコマンドは production、web、`--platform all`、`eas build`、`eas submit` を扱わない。

## 反映確認

コマンドは端末への反映までは確かめない。端末で確認する。

`_layout.tsx` で `fetchUpdateAsync()` 成功後に `reloadAsync()` を呼んでいるため、**1回のコールドスタートで反映される**。起動中に update のダウンロード → 自動リロードが走る。

ただし `reloadAsync()` が入る前のビルドでは2回のコールドスタートが必要になる（1回目でダウンロード、2回目で適用）。

## `--platform` を個別指定する理由

`eas update` はデフォルトで全プラットフォーム（web/ios/android）のバンドルをエクスポートする。`assets/favicon.png` が空ファイルの場合、web 向けエクスポートで Jimp の MIME 判定エラーが出る。`--platform android` と `--platform ios` を個別に実行して web を除外する。`--platform` はカンマ区切りの複数指定もできない。

## トラブルシューティング

### OTA が反映されない

`adb logcat -s ReactNativeJS:*` で `[updates]` ログを確認する。

| ログ | 意味 | 対処 |
|------|------|------|
| `isEnabled: false` | expo-updates が無効 | app.json の plugins に `expo-updates` があるか確認、ネイティブリビルド |
| `reason: "updatePreviouslyFailed"` | 過去の update 適用でクラッシュしたため、以降の同一 update をスキップ | アプリのデータを消去（設定 → アプリ → Actiko → ストレージ → データを消去）してから再試行。新しい update ID で配信すれば別 update として扱われる |
| `reason: "noUpdateAvailableOnServer"` | サーバーに新しい update がない | 正常。最新の update が適用済み |
| `EXPO_PUBLIC_API_URL is not set` | 環境変数なしでバンドルされた | EAS の preview environment に変数が登録されているか `eas env:list --environment preview` で確認し、上の手順で再配信 |

### `updatePreviouslyFailed` のメカニズム

expo-updates は update 適用後にクラッシュを検知すると、その update ID を「失敗」としてマークする。以降の `checkForUpdateAsync()` は同じ update に対して `isAvailable: false` を返す。別の update ID で配信するか、アプリのデータを消去するとフラグがリセットされる。

### iOS のログ確認

Mac から Console.app または `idevicesyslog` でログを確認する。

```bash
# libimobiledevice をインストール済みの場合
idevicesyslog | grep -i "updates\|ReactNativeJS"
```

Mac がない場合は Expo の開発クライアント（`npx expo start --dev-client`）経由でターミナルにログが出力される。

### adb の接続（Android）

1. 実機の開発者オプション → USB デバッグを有効化
2. USB 接続後、接続モードを「ファイル転送（MTP）」に変更
3. `adb devices` でデバイスが認識されることを確認

```bash
# Android SDK の adb を直接使う場合
"$LOCALAPPDATA/Android/Sdk/platform-tools/adb.exe" devices
```
