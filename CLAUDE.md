# CLAUDE.md

LINE・Alexa からバス発車時刻を問い合わせるボット。Cloudflare Workers (`*.workers.dev`) + Turso (libSQL) の無料枠で動作する。セットアップは `bun run setup`。

## ルール一覧

詳細は `.claude/rules/` を参照:

| ファイル | 内容 |
|---------|------|
| `architecture.md` | 技術スタック・コーディング規約・禁止事項 |
| `structure.md` | ディレクトリ構成と各ファイルの役割 |
| `setup.md` | 初回セットアップ・環境変数・インフラ手順 |
| `development.md` | 開発コマンド・ワークフロー・コミット前チェック・スキル一覧 |

## 作業の流れ

1. 実装する（規約は `architecture.md`）
2. `/check` — 型チェック・lint・テスト
3. `/sync-docs` — `docs/` と `.claude/rules/` に反映（Stop hook が未反映を知らせる）
4. `/pr` — 日本語で PR を作成

デプロイは `/deploy`（ユーザーが明示的に頼んだときのみ）。時刻表の取り込みは `/import-timetable`。

## エンドポイント早見表

| メソッド | パス | 説明 |
|---------|------|------|
| `GET` | `/search?busStopId=1` | 次の発車時刻 (JSON) |
| `POST` | `/line` | LINE Webhook |
| `POST` | `/alexa` | Alexa スキル |
| `GET` | `/admin` | 管理画面 (パスキーでログイン) |
| `GET` | `/admin/api/auth/status` | パスキー登録状態確認 |
| `POST` | `/admin/api/auth/register/start` | パスキー登録開始 (Bearer bootstrap) |
| `POST` | `/admin/api/auth/register/finish` | パスキー登録完了 |
| `POST` | `/admin/api/auth/login/start` | パスキーログイン開始 |
| `POST` | `/admin/api/auth/login/finish` | パスキーログイン完了 → Cookie 発行 |
| `POST` | `/admin/api/auth/logout` | ログアウト (Cookie 削除) |
| `POST` | `/admin/api/timetable/bulk` | 時刻表の一括登録 (貼り付けテキスト) |
| `*` | `/admin/api/*` | 管理 REST API (Cookie セッション認証) |
