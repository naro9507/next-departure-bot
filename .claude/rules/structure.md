# ディレクトリ構成

```
src/
├── index.ts               # ルーティング定義 (itty-router AutoRouter)
├── types.ts               # Env インターフェース (Workers シークレット一覧)
├── db/
│   ├── schema.ts          # Drizzle スキーマ定義 (bus_stops, timetable, passkey_credentials)
│   └── client.ts          # @libsql/client/web ファクトリ関数
├── utils/
│   ├── time.ts            # JST 時刻取得 (曜日区分・前日区分)・表示/読み上げフォーマット
│   ├── holiday.ts         # 日本の祝日判定 (祝日・振替休日・国民の休日、計算式のみ)
│   ├── parseBusStopId.ts  # LINE メッセージ → バス停 ID (全角・漢数字対応)
│   ├── parseTimes.ts      # 管理画面の一括登録テキスト → 時刻リスト
│   ├── lineMessages.ts    # LINE 返信の Flex Message / クイックリプライ組み立て
│   └── session.ts         # HMAC-SHA256 署名付き HttpOnly Cookie ユーティリティ
├── repository/
│   ├── timeTable.ts       # DB クエリ関数 (次発・後続便 [日跨ぎ対応]・バス停/時刻表 CRUD・一括登録)
│   └── passkey.ts         # パスキークレデンシャル CRUD
└── handlers/
    ├── search.ts          # GET /search?busStopId=N
    ├── admin.ts           # /admin/api/* の REST API ハンドラ (Cookie セッション認証)
    ├── adminPage.ts       # GET /admin の Alpine.js HTML (パスキー UI)
    ├── auth.ts            # /admin/api/auth/* (WebAuthn 登録・認証・ログアウト)
    ├── line.ts            # POST /line (LINE Webhook)
    └── alexa.ts           # POST /alexa (Alexa スキル)

test/                      # bun test のユニットテスト (tsc の対象外)
├── holiday.test.ts
├── time.test.ts           # getJSTTime / formatTime / pickNextDeparture
├── parseBusStopId.test.ts
├── parseTimes.test.ts
├── lineMessages.test.ts
├── timeTable.test.ts      # インメモリ libSQL で次発検索・削除・一括登録の SQL を検証
├── alexa.test.ts          # DB を使わない経路のみ
├── setup.test.ts          # .prod.vars の読み書き (scripts/lib.ts)
├── lineWebhook.test.ts    # LINE Webhook 設定の API 呼び出し
├── alexaDeploy.test.ts    # マニフェスト生成・スキル ID 読み取り・対話モデルとハンドラの整合
├── app.test.ts            # ルーター経由の結合テスト (search / LINE / Alexa / 管理 API / 認証)
└── helpers/testDb.ts      # インメモリ libSQL (全テーブル) を作るヘルパー

scripts/
├── setup.ts               # bun run setup: Turso DB 作成・スキーマ適用・デプロイ・シークレット・LINE Webhook
├── alexaDeploy.ts         # bun run alexa:deploy: alexa/ を ASK CLI で反映し ALEXA_APP_ID を設定
├── lineWebhook.ts         # LINE Webhook URL の設定・テスト送信 (Messaging API)
└── lib.ts                 # .prod.vars の読み書き・コマンド実行

alexa/                     # Alexa スキル定義 (ASK CLI プロジェクト)
├── ask-resources.json
├── skill.template.json    # マニフェスト (エンドポイントは __WORKER_URL__)
└── skill-package/interactionModels/custom/ja-JP.json  # 対話モデル

.prod.vars.example         # 本番シークレットのひな形 (.prod.vars は git 管理外)
.dev.vars.example          # ローカル開発用のひな形 (.dev.vars は git 管理外)
wrangler.jsonc             # Worker 設定 (workers_dev: true)

.claude/
├── rules/                 # Claude が自動で読み込むルールファイル群
├── skills/                # スキル (check / sync-docs / pr / deploy / import-timetable)
├── hooks/                 # check-docs-sync.sh (Stop hook)
└── settings.json          # hook 登録・permissions (シークレットの読み取り禁止)

.github/
└── pull_request_template.md  # PR テンプレート (日本語)
```

## 新しいエンドポイントを追加するとき

1. `src/handlers/` に新しいハンドラファイルを作成
2. `src/index.ts` にルートを追加
3. 新しいシークレットが必要なら `src/types.ts` / `scripts/setup.ts` / `.prod.vars.example`・`.dev.vars.example` を更新

## DB スキーマ

```
bus_stops            id, name, created_at
timetable            id, bus_stop_id, day_type(weekday|saturday|holiday), hour, minute, created_at
passkey_credentials  id(credential_id), public_key, counter, created_at
```

- `hour` は 0〜30（終電が翌日にまたぐ場合は 24 以上）
- `day_type` は JST の日付で自動判定（日曜・祝日 → holiday）
- 0 時台などは前日の `day_type` の 24 時以降の便も次発候補にする
- `passkey_credentials.public_key` は COSE 公開鍵を base64url エンコードして保存
