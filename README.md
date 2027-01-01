# next-departure-bot

LINE・Alexa に話しかけると次のバス発車時刻を教えてくれるボット。
Cloudflare Workers と Turso の無料枠だけで動く（独自ドメイン不要）。

## 技術スタック

| レイヤー | 技術 |
|----------|------|
| ランタイム | Cloudflare Workers（`*.workers.dev`） |
| ルーター | itty-router v5 |
| DB | Turso (libSQL) |
| ORM | Drizzle ORM |
| バリデーション | Zod |
| Lint | oxlint |
| Format | dprint |
| セットアップ | `bun run setup`（turso CLI + wrangler） |

## 機能

- **LINE Bot**: バス停番号を送ると、バス停名・次の便（あと何分）・その後の便をカードで返信。バス停はボタンで選べる
- **Alexa スキル**: 「次のバスは？」で音声案内
- **管理画面** (`/admin`): バス停・時刻表をブラウザから編集（時刻表の貼り付けによる一括登録に対応）
- 平日 / 土曜 / 休日で時刻表を自動切り替え（JST 基準、祝日・振替休日にも対応）
- 日付をまたいだ直後は前日ダイヤの深夜便（24:xx）も案内
- 管理画面はパスキー (WebAuthn) でログイン

## エンドポイント

| メソッド | パス | 説明 |
|---------|------|------|
| `GET` | `/search?busStopId=1` | 次の発車時刻を JSON で取得 |
| `POST` | `/line` | LINE Webhook |
| `POST` | `/alexa` | Alexa スキル |
| `GET` | `/admin` | 管理画面 |
| `*` | `/admin/api/auth/*` | パスキー登録・ログイン・ログアウト |
| `*` | `/admin/api/*` | 管理 REST API (パスキーログインの Cookie セッション認証) |

## 費用

すべて無料枠で収まる（個人利用の規模）。

| サービス | 無料枠 |
|---------|-------|
| Cloudflare Workers | 1 日 10 万リクエスト |
| Turso | 無料プラン |
| LINE 公式アカウント | 応答（返信）メッセージは無料 |
| Alexa | 無料 |

## セットアップ

### 1. アカウントとツール

- [Cloudflare](https://dash.cloudflare.com/sign-up) アカウント（無料）
- [Turso](https://turso.tech) アカウント（無料）と [turso CLI](https://docs.turso.tech/cli/installation)
- [Bun](https://bun.sh)
- LINE で使う場合: [LINE 公式アカウント](https://entry.line.biz/) を作り、Messaging API を有効化（[LINE Developers Console](https://developers.line.biz/) でチャネルを確認）
- Alexa で使う場合: [Amazon 開発者アカウント](https://developer.amazon.com/alexa/console/ask)

### 2. ログインと値の記入

```bash
bun install
turso auth login
bunx wrangler login

cp .prod.vars.example .prod.vars
# .prod.vars に LINE のチャネルシークレットと長期チャネルアクセストークンを記入
```

### 3. セットアップを実行

```bash
bun run setup
```

次の処理をまとめて行う（何度実行しても安全）。

1. Turso に DB `next-departure-bot` を作成（既にあればそのまま使う）し、Worker 用のトークンを発行
2. DB スキーマを適用（`drizzle-kit push`）
3. Worker をデプロイ（`https://next-departure-bot.<subdomain>.workers.dev`）
4. Workers シークレットを設定（`wrangler secret bulk`）。`ADMIN_API_TOKEN` が空なら生成して `.prod.vars` に保存

### 4. 仕上げ

1. `https://<worker>/admin` を開き、`.prod.vars` の `ADMIN_API_TOKEN` でパスキーを登録
2. バス停と時刻表を登録（「まとめて登録」に時刻表を貼り付け）
3. **LINE**: LINE Developers Console の Webhook URL に `https://<worker>/line` を設定し「Webhook の利用」をオン。LINE 公式アカウントの自動応答メッセージはオフ
4. **Alexa**: カスタムスキル（日本語）を作り、エンドポイントに `https://<worker>/alexa` を設定（証明書は「ワイルドカード証明書のサブドメイン」を選択）。インテント `GetNextBusIntent` にスロット `BusStop`（`AMAZON.NUMBER`）を定義。スキル ID を `.prod.vars` の `ALEXA_APP_ID` に書いて `bun run setup --secrets-only`

### 2 回目以降

```bash
bun run deploy                  # コードを変えたとき
bun run setup --secrets-only    # .prod.vars を変えたとき
bun run setup                   # スキーマを変えたとき (db:push も実行される)
```

## ローカル開発

```bash
cp .dev.vars.example .dev.vars
turso dev --db-file local.db    # 別ターミナルでローカル DB を起動 (http://127.0.0.1:8080)
TURSO_DATABASE_URL=http://127.0.0.1:8080 bun run db:push
bun run dev
```

## コマンド一覧

```bash
bun run setup        # 本番環境のセットアップ (DB 作成・スキーマ・デプロイ・シークレット)
bun run dev          # ローカル開発サーバー起動
bun run deploy       # Cloudflare Workers にデプロイ
bun run lint         # oxlint でコードチェック
bun run test         # bun test でユニットテスト
bun run format       # dprint でフォーマット
bun run db:generate  # Drizzle マイグレーションファイル生成
bun run db:push      # DB にスキーマを直接適用
bun run cf-typegen   # Cloudflare バインディング型を生成
```
