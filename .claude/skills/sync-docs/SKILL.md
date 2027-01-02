---
name: sync-docs
description: コード (src/ scripts/ alexa/ wrangler.jsonc) の変更を docs/ の仕様書、.claude/rules/、CLAUDE.md、README.md に反映する。API・DB・管理画面・インフラ・設計方針を変えたとき、または Stop hook に促されたときに使う。
allowed-tools: Bash(git log:*), Bash(git diff:*), Bash(git show:*), Bash(git rev-parse:*), Read, Edit, Grep, Glob
---

直近のコード変更を、ドキュメントとルールに反映する。実装コードは変更しない。

## 1. 反映対象の変更を特定する

```bash
git log --oneline -15
# docs 側の最新コミット以降のコード変更
git diff --stat "$(git log -1 --format=%H -- docs .claude/rules CLAUDE.md README.md)"..HEAD -- src scripts alexa wrangler.jsonc
```

## 2. 変更ファイルごとに更新先を決める

| 変更ファイル | 更新先 |
|------------|-------|
| `src/handlers/search.ts` / `admin.ts` / `auth.ts` / `line.ts` / `alexa.ts` | `docs/api.md` |
| `src/db/schema.ts` / `src/repository/` | `docs/database.md`、`.claude/rules/structure.md` の DB スキーマ |
| `src/handlers/adminPage.ts` | `docs/admin.md` |
| `scripts/` / `alexa/` / `wrangler.jsonc` / `.prod.vars.example` | `docs/infrastructure.md`、`.claude/rules/setup.md`、`README.md` のセットアップ |
| ファイルの追加・削除 | `.claude/rules/structure.md` |
| 新しい技術・規約・設計判断 | `.claude/rules/architecture.md` |
| エンドポイントの追加・削除 | `CLAUDE.md` の早見表、`README.md` |
| 開発コマンド・ワークフロー | `.claude/rules/development.md` |

## 3. 更新する

- コードから読み取れる事実（エンドポイント、フィールド、バリデーション、挙動）だけを書く。推測や未実装の内容は書かない
- 実態と合わなくなった記述は直す。削除された機能は消す
- typo や内部実装だけの変更なら、ドキュメント更新は不要

## 4. 終わり方

- **更新した場合**: 変更したファイルだけをコミットする（例: `仕様書とルールを更新 (セッション反映)`）
- **反映不要と判断した場合**: Stop hook が同じ変更で再び促さないよう記録する

  ```bash
  git rev-parse HEAD > "$(git rev-parse --git-dir)/claude-docs-synced"
  ```

どちらの場合も、何を更新したか（または不要と判断した理由）を 1〜2 行で報告する。
