# インフラ仕様

無料枠だけで動かす構成。独自ドメインは使わない。

## 構成概要

```
Cloudflare Workers (https://next-departure-bot.<subdomain>.workers.dev)
  ├── スクリプト        ← wrangler deploy
  └── Workers シークレット ← wrangler secret bulk (bun run setup)
Turso (libSQL)          ← turso CLI (bun run setup)
LINE Messaging API      ← Webhook URL を API で設定 (bun run setup)
Alexa スキル            ← alexa/ の定義を ASK CLI で反映 (bun run alexa:deploy)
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
| 7 | LINE の Webhook URL を `<WORKER_URL>/line` に設定し、テスト送信 | `PUT /v2/bot/channel/webhook/endpoint` → `GET` 同 → `POST /v2/bot/channel/webhook/test` |

5 で得た URL は `.prod.vars` の `WORKER_URL` に保存する（シークレットにはしない）。
7 は「Webhook の利用」がオフ、またはテスト送信が失敗しても止まらず警告だけ出す。

`bun run setup --secrets-only` は 1・6 だけを行う（DB の URL・トークンは `.prod.vars` に書かれていればそれを使い、なければ 2・3 で取得する）。

何度実行しても安全。実行のたびに Turso のトークンを新しく発行する（古いトークンも失効しない）。

環境変数 `DB_NAME` で DB 名を変えられる（既定: `next-departure-bot`）。`TURSO_BIN` / `WRANGLER_BIN` / `DB_PUSH_BIN` はテスト用にコマンドを差し替えるためのもの（`LINE_API_FETCH=skip` で 7 を飛ばす）。

---

## `bun run alexa:deploy` の処理

前提: `bun run setup` 済み（`WORKER_URL` がある）、`bunx ask-cli configure` で Amazon 開発者アカウントにログイン済み。

| ファイル | 内容 | git |
|---------|------|-----|
| `alexa/ask-resources.json` | ASK CLI のプロジェクト設定（Lambda は使わない） | 管理 |
| `alexa/skill.template.json` | マニフェスト。スキル名・説明・配信国 (JP)・エンドポイント `__WORKER_URL__/alexa`（ワイルドカード証明書） | 管理 |
| `alexa/skill-package/interactionModels/custom/ja-JP.json` | 対話モデル。呼び出し名「バス時刻案内」、`GetNextBusIntent`（スロット `BusStop`: `AMAZON.NUMBER`） | 管理 |
| `alexa/skill-package/skill.json` | テンプレートから生成 | 管理外 |
| `alexa/.ask/ask-states.json` | ASK CLI が保存するスキル ID | 管理外 |

| 順 | 処理 |
|---|------|
| 1 | テンプレートの `__WORKER_URL__` を置き換えて `skill.json` を生成 |
| 2 | `ask deploy`（初回は作成、以降は更新。対話モデルもビルド） |
| 3 | `ask smapi set-skill-enablement --stage development`（テストを有効化。失敗しても警告のみ） |
| 4 | スキル ID が `ALEXA_APP_ID` と違えば `.prod.vars` に保存し、`bun run setup --secrets-only` |

`alexa/.ask/` を消すと次回は別のスキルが新規作成される。テスト用に `ASK_BIN` / `SETUP_BIN` / `ALEXA_DIR` で差し替えられる。

---

## シークレット

| シークレット名 | 値のソース | 必須 |
|--------------|----------|------|
| `TURSO_DATABASE_URL` | setup が `turso db show --url` で取得 | ✅ |
| `TURSO_AUTH_TOKEN` | setup が `turso db tokens create` で発行 | ✅ |
| `LINE_CHANNEL_SECRET` | `.prod.vars` | ✅ |
| `LINE_CHANNEL_ACCESS_TOKEN` | `.prod.vars` | ✅ |
| `ALEXA_APP_ID` | `.prod.vars`（`alexa:deploy` が書き込む。空なら設定しない = ID を検証しない） | - |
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
bun run alexa:deploy            # Alexa スキル定義の変更時
```
