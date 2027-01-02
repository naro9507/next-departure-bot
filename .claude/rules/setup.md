# セットアップ

無料枠だけで動かす（独自ドメイン不要）。Terraform は使わない。

## 必要なアカウント・ツール

- [Cloudflare](https://cloudflare.com) アカウント（Workers 用。無料）
- [Turso](https://turso.tech) アカウント（DB 用。無料）と turso CLI
- [Bun](https://bun.sh) ランタイム
- LINE 公式アカウント + LINE Developers（Messaging API）
- Alexa を使う場合のみ Amazon 開発者アカウント

## 初回セットアップ手順

```bash
bun install
turso auth login
bunx wrangler login
cp .prod.vars.example .prod.vars   # LINE の値を記入
bun run setup                      # DB 作成 → スキーマ → デプロイ → シークレット → LINE Webhook

# Alexa を使う場合
bunx ask-cli configure
bun run alexa:deploy               # alexa/ のスキル定義を作成・更新し、ALEXA_APP_ID を設定
```

処理の詳細は `docs/infrastructure.md`。

## 環境変数ファイル

| ファイル | 用途 | git |
|---------|------|-----|
| `.prod.vars` | 本番のシークレット（`bun run setup` が読む） | 管理外 |
| `.dev.vars` | ローカル開発（`bun run dev` が読む） | 管理外 |
| `.prod.vars.example` / `.dev.vars.example` | ひな形 | 管理 |

`.prod.vars` の `WORKER_URL` はスクリプト間の受け渡し用（Workers シークレットにはしない）。

## シークレット管理の方針

| 用途 | 管理方法 |
|------|---------|
| 本番環境 | `.prod.vars` → `bun run setup`（`wrangler secret bulk`） |
| ローカル開発 | `.dev.vars` |

新しいシークレットを追加する場合は必ず以下を同時に更新する:
1. `src/types.ts` の `Env` インターフェース
2. `scripts/setup.ts` の `REQUIRED_VARS` または `OPTIONAL_VARS`
3. `.prod.vars.example` と `.dev.vars.example`

## インフラ管理の役割分担

| 対象 | ツール | コマンド |
|------|--------|---------|
| Worker スクリプト | Wrangler | `bun run deploy` |
| Turso DB + トークン | turso CLI | `bun run setup` |
| DB スキーマ | drizzle-kit | `bun run setup`（または `bun run db:push`） |
| Workers シークレット | Wrangler | `bun run setup --secrets-only` |
| LINE Webhook URL | Messaging API | `bun run setup` |
| Alexa スキル (`alexa/`) | ASK CLI | `bun run alexa:deploy` |

## 管理画面の保護

独自ドメインがないため WAF による IP 制限はしない。パスキー + HttpOnly Cookie セッションで保護する。
コード側で IP 制限を実装しない（将来ドメインを使うときは Cloudflare WAF で重ねる）。
