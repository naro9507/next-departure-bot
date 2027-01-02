# 開発ワークフロー

## コマンド一覧

```bash
bun run setup        # 本番環境のセットアップ (DB 作成・スキーマ・デプロイ・シークレット・LINE Webhook)
bun run alexa:deploy # Alexa スキルの作成・更新 (ASK CLI)
bun run dev          # ローカル開発サーバー起動 (wrangler dev)
bun run deploy       # Cloudflare Workers にデプロイ
bun run lint         # oxlint でコードチェック
bun run test         # bun test でユニットテスト (test/)
bun run format       # dprint でフォーマット
bun run db:generate  # Drizzle マイグレーションファイル生成
bun run db:push      # スキーマを Turso に直接適用
bun run cf-typegen   # Cloudflare バインディング型を生成
```

## コミット前に必ず実行する

```bash
bunx tsc --noEmit   # 型エラーがゼロであること
bun run lint        # oxlint の警告・エラーがゼロであること
bun run test        # テストがすべて通ること
```

いずれかが失敗したままコミットしない。

## ブランチ運用

- 機能開発: `feature/<name>`
- バグ修正: `fix/<name>`
- ドキュメント: `docs/<name>`
- PR は日本語で作成する（`/pr` スラッシュコマンドを使う）

## Claude Code のスキル・フック

スキルは `.claude/skills/<name>/SKILL.md`、フックは `.claude/settings.json` に定義する（`.claude/commands/` は使わない）。

| スキル | 説明 |
|-------|------|
| `/check` | 型チェック・lint・テストをまとめて実行 |
| `/sync-docs` | コード変更を `docs/`・`.claude/rules/`・`CLAUDE.md`・`README.md` に反映 |
| `/pr` | 日本語で PR を作成（`/check` と `/sync-docs` を前提とする） |
| `/deploy` | 本番デプロイ手順（ユーザーが明示的に呼んだときだけ。Claude からは起動しない） |
| `/import-timetable` | 時刻表 (PDF・画像・URL) を管理画面の「まとめて登録」用テキストに変換 |

| フック | 動作 |
|-------|------|
| Stop: `.claude/hooks/check-docs-sync.sh` | `src/`・`scripts/`・`alexa/`・`wrangler.jsonc` の最新コミットが docs 側に未反映のときだけ `/sync-docs` を促す。反映不要なら `/sync-docs` が `.git/claude-docs-synced` に記録し、同じ変更では再び促さない |

`.claude/settings.json` の `permissions` で、チェック系コマンドを許可し、シークレットのファイル（`.dev.vars`・`.prod.vars`）の読み取りと `wrangler secret` の実行を禁止している。

## LINE / Alexa のローカルテスト

- **LINE**: ngrok でトンネリングして LINE Developers Console の Webhook URL に設定
- **Alexa**: Alexa Developer Console のシミュレータを使用

## Turso データの確認

```bash
turso db shell <db-name>
# または
turso db shell next-departure-bot
```
