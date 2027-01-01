---
name: check
description: コミット前チェック (型チェック・lint・テスト) をまとめて実行し、失敗があれば原因を示す。コードを変更した後、コミットや PR の前に使う。
allowed-tools: Bash(bunx tsc --noEmit), Bash(bun run lint), Bash(bun run test:*), Bash(bun test:*), Bash(bun install)
---

次の 3 つを実行する。`node_modules` がなければ先に `bun install`。

```bash
bunx tsc --noEmit   # 型エラー 0
bun run lint        # oxlint の警告・エラー 0
bun run test        # テスト全件成功
```

## 報告

- 3 つとも通れば、テスト件数を添えて一行で報告する
- 失敗したら、該当箇所 (`ファイル:行`) と原因をまとめ、修正案を示す
  - ユーザーが修正を頼んでいる文脈なら、そのまま直して再実行する

## 注意

- テストをスキップ・削除して通すことはしない
- `test/` は tsc の対象外 (`tsconfig.json` の `exclude`)。テストの型の誤りは `bun test` の実行時に出る
- `bun run format` (dprint) はプラグインをネットワークから取得する。取得できない環境ではスキップし、その旨を伝える
