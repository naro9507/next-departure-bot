# アーキテクチャガイドライン

## 技術スタック

| レイヤー | 技術 | 変更禁止の理由 |
|----------|------|--------------|
| ランタイム | Cloudflare Workers | エッジ実行 |
| ルーター | itty-router v5 (`AutoRouter`) | Hono は使わない |
| DB | Turso (libSQL) | D1 は使わない |
| ORM | Drizzle ORM | libSQL 対応 |
| バリデーション | Zod v4 | |
| Lint | oxlint | Biome / ESLint は使わない |
| Format | dprint | Prettier / Biome は使わない |
| セットアップ | `bun run setup`（turso CLI + wrangler） | 無料枠・独自ドメインなしで運用する。Terraform は使わない |

## ルーティング規約

ハンドラのシグネチャは必ず以下の形式にすること:

```ts
export async function handleXxx(req: IRequest, env: Env): Promise<Response>
```

`src/index.ts` にルートを集約し、ハンドラは `src/handlers/` 以下に分割する。

## DB アクセス規約

- **必ず `@libsql/client/web` を使う** (`@libsql/client` の Node.js 版は Workers 非対応)
- DB クライアントはハンドラ内で毎回生成する:
  ```ts
  const db = createDb(env.TURSO_DATABASE_URL, env.TURSO_AUTH_TOKEN);
  ```
- クエリ関数は `src/repository/timeTable.ts` に集約し、ハンドラに直接 Drizzle を書かない

## シークレット管理

| シークレット | 管理方法 |
|------------|---------|
| Workers シークレット | `.prod.vars`（git 管理外）→ `bun run setup` が `wrangler secret bulk` で設定 |
| ローカル開発 | `.dev.vars` (git 管理外) |

新しいシークレットを追加するときは必ず以下の 3 箇所を更新する:
1. `src/types.ts` の `Env` インターフェース
2. `scripts/setup.ts` の `REQUIRED_VARS` / `OPTIONAL_VARS`
3. `.prod.vars.example` と `.dev.vars.example`

## インフラ管理の方針

| 対象 | ツール |
|------|--------|
| Worker スクリプト本体 | `bun run deploy` (Wrangler)。公開先は `*.workers.dev`（`wrangler.jsonc` の `workers_dev: true`） |
| Turso DB / トークン | turso CLI（`bun run setup`） |
| DB スキーマ | drizzle-kit push（`bun run setup` / `bun run db:push`） |
| Workers シークレット | `wrangler secret bulk`（`bun run setup`） |

**初回**: `bun run setup` が DB 作成 → スキーマ → デプロイ → シークレットの順に行う（シークレットはスクリプトが存在してから設定できるため、デプロイが先）。
`scripts/setup.ts` は何度実行しても安全にする（既存の DB は作り直さない）。外部コマンドは `TURSO_BIN` / `WRANGLER_BIN` / `DB_PUSH_BIN` で差し替えてテストできるようにしておく。

## `/admin` セキュリティ

- 独自ドメインを使わないため WAF による IP 制限はしない。コードでも IP 制限は実装しない
- エンドポイント認証は **パスキー (WebAuthn / FIDO2)** + **HttpOnly Cookie セッション**
  - Bearer Token 認証は廃止済み（`ADMIN_API_TOKEN` は初回パスキー登録のブートストラップ用のみ）
  - 認証ライブラリ: `@simplewebauthn/server`（Cloudflare Workers 対応、Web Crypto API 使用）
  - セッション Cookie: HMAC-SHA256 署名、`HttpOnly; SameSite=Strict`、24時間有効
  - チャレンジ管理: HMAC 署名によるステートレス方式（DB/KV 不要、5分有効）
  - パスキー公開鍵は `passkey_credentials` テーブル (Turso) に保存
  - 関連ファイル: `src/handlers/auth.ts` / `src/repository/passkey.ts` / `src/utils/session.ts`

## コミット前チェック

コードを変更したら必ず以下を実行してからコミットする:

```bash
bunx tsc --noEmit   # 型エラーがないこと
bun run lint        # oxlint でエラーがないこと
bun run test        # ユニットテストが通ること
```

## JST 時刻

Cloudflare Workers は UTC で動作する。JST 変換は `src/utils/time.ts` の `getJSTTime()` を使う。
直接 `new Date()` から時刻を取得してはいけない（テストでは `getJSTTime(now)` に Date を渡す）。

- `getJSTTime()` は `dayType`（今日）と `previousDayType`（前日）を返す。祝日は `src/utils/holiday.ts` で判定し holiday 扱い
- 次発検索は `getNextDeparture(db, busStopId, getJSTTime())`、複数便は `getUpcomingDepartures(db, busStopId, now, limit)` を使う。前日ダイヤの 24 時以降の便も自動で考慮される
- 表示は `formatTime()`、音声読み上げ（Alexa）は `formatTimeForSpeech()` を使う

## テスト

- `bun test` を使う。テストは `test/` に置き、`tsconfig.json` の `exclude` で tsc の対象外にしている（`bun:test` の型と Workers の型が衝突するため）
- ロジックは DB に依存しない純粋関数に切り出してテストする（例: `pickNextDeparture`、`parseBusStopId`）
- 結合テスト（`test/app.test.ts`）は `mock.module("../src/db/client")` で DB をインメモリ libSQL（`test/helpers/testDb.ts`）に差し替え、`src/index.ts` のルーターに Request を投げる
  - 時刻は `setSystemTime()` で固定、LINE 返信 API は `globalThis.fetch` を差し替えて検証する
  - 管理 API は `createSessionValue(ADMIN_API_TOKEN)` で Cookie を作って呼ぶ

## LINE の返信

- 返信メッセージは `src/utils/lineMessages.ts` の純粋関数で組み立て、ハンドラには JSON を直書きしない
- Flex Message には必ず `altText`（400 文字以内）を付け、通知だけで内容が分かる文言にする
- LINE の上限を守る: クイックリプライ 13 件・ラベル 20 文字、ボタンラベル 40 文字

## 外部リクエストの検証

- LINE: `x-line-signature` を `crypto.subtle.verify` で検証（文字列の `===` 比較はしない）
- LINE: イベントごとに try/catch し、失敗はログに残して常に 200 を返す（返信 API の通信エラーで 500 にしない）
- Alexa: アプリケーション ID（`context.System` 優先）とタイムスタンプ（±150 秒）を検証。署名検証は未実装
