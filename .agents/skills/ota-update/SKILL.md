---
name: ota-update
description: native build との互換性を確認して EAS Update を配信する。
---

# OTA Update

stg (preview) への配信は、リポジトリのルートで次のコマンドを使う。基準 build・runtimeVersion・native 変更・利用枠の確認から配信まで、コマンドが行う。

```bash
pnpm actiko ota stg --platform <ios|android> --message "変更の要約" --dry-run
pnpm actiko ota stg --platform <ios|android> --message "変更の要約"
```

オプションと確認の内容は `docs/ops/mobile-ota.md`。

- コマンドが止まったら、表示された理由を報告する。`eas update` を直接打って回避したり、native build へ無断で切り替えたりしない。
- 配信の途中で失敗したら、Dashboard で配信の有無を確かめるまで再実行しない。
- 「iOSだけOTA配信して」などの明示依頼は、その対象への配信承認として扱い、`--dry-run` が通ればそのまま配信まで進める。配信対象・内容の変更や、利用枠の超過などの未承認事項が出たときだけ、その差分を示して確認する。
- production はこのコマンドの対象外。依頼されたら、配信前に手順と承認範囲を確認する。

Update ID・Dashboard URL・実際に確認できた反映状況を報告する。コマンドは端末への反映を確かめない。
