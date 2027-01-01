# インフラ仕様

無料枠だけで動かす構成。独自ドメインは使わない。

## 構成概要

```
Cloudflare Workers (https://next-departure-bot.<subdomain>.workers.dev)
  ├── スクリプト        ← wrangler deploy
  └── Workers シークレット ← wrangler secret bulk (bun run setup)
Turso (libSQL)          ← turso CLI (bun run setup)
```

セットアップは `scripts/setup.ts`（`bun run setup`）にまとめている。Terraform は使わない。

---

## `bun run setup` の処理

前提: `turso auth login` と `bunx wrangler login` を済ませ、`.prod.vars` に値を記入してあること。

| 順 | 処理 | コマンド |
|---|------|---------|
| 1 | ログイン確認 | `turso auth whoami` / `wrangler whoami` |
| 2 | DB を作成（既にあればスキップ） | `turso db show <name> --url` / `turso db create <name>` |
| 3 | Worker 用トークンを発行 | `turso db tokens create <name>` |
| 4 | スキーマを適用 | `bun run db:push`（drizzle-kit push） |
| 5 | Worker をデプロイ | `wrangler deploy --minify` |
| 6 | シークレットを設定 | `wrangler secret bulk <一時 JSON>`（実行後すぐ削除。値は表示しない） |

`bun run setup --secrets-only` は 1・6 だけを行う（DB の URL・トークンは `.prod.vars` に書かれていればそれを使い、なければ 2・3 で取得する）。

何度実行しても安全。実行のたびに Turso のトークンを新しく発行する（古いトークンも失効しない）。

環境変数 `DB_NAME` で DB 名を変えられる（既定: `next-departure-bot`）。`TURSO_BIN` / `WRANGLER_BIN` / `DB_PUSH_BIN` はテスト用にコマンドを差し替えるためのもの。

---

## シークレット

| シークレット名 | 値のソース | 必須 |
|--------------|----------|------|
| `TURSO_DATABASE_URL` | setup が `turso db show --url` で取得 | ✅ |
| `TURSO_AUTH_TOKEN` | setup が `turso db tokens create` で発行 | ✅ |
| `LINE_CHANNEL_SECRET` | `.prod.vars` | ✅ |
| `LINE_CHANNEL_ACCESS_TOKEN` | `.prod.vars` | ✅ |
| `ALEXA_APP_ID` | `.prod.vars`（空なら設定しない = ID を検証しない） | - |
| `ADMIN_API_TOKEN` | `.prod.vars`（空なら setup が生成して書き込む） | ✅ |

`.prod.vars` は `.gitignore` 済み。ひな形は `.prod.vars.example`。

---

## 管理画面の保護

独自ドメインを使わないため、Cloudflare WAF（ゾーン単位の機能）による IP 制限はしない。
`/admin/api/*` はパスキー (WebAuthn) ログインで発行される HttpOnly Cookie セッションで保護する（[admin.md](./admin.md)）。
`/admin` の HTML 自体は誰でも取得できるが、データはログインしないと取得・変更できない。

将来独自ドメインを使う場合は、`wrangler.jsonc` に `routes`（custom domain）を追加して `workers_dev` を `false` にし、
Cloudflare ダッシュボードで WAF カスタムルールを追加すれば IP 制限を重ねられる。

---

## デプロイフロー

```bash
bun run setup                   # 初回 / スキーマ変更時
bun run deploy                  # コード変更時
bun run setup --secrets-only    # シークレット変更時
```
