---
name: deploy
description: Cloudflare Workers への本番デプロイを、チェック → デプロイ → 動作確認の順に進める。ユーザーがデプロイを明示的に頼んだときだけ使う。
disable-model-invocation: true
argument-hint: "[--first] 初回デプロイなら --first"
---

本番に影響する操作なので、各ステップの結果を見てから次へ進む。失敗したら止めてユーザーに確認する。

## 1. 事前確認

- `main` ブランチで、リモートと同期していること (`git status -sb`)
- `/check` が全部通ること
- 前回デプロイ以降に `src/db/schema.ts` が変わっているか (`git log --oneline -- src/db/schema.ts`)
- `terraform/` やシークレット (`src/types.ts` の `Env`) が変わっているか

## 2. デプロイ

**初回 (`--first`)**: 順番が重要（Workers シークレットはスクリプトが存在してから設定できる）

```bash
bun run deploy
cd terraform && terraform init && terraform apply   # Turso・WAF・シークレット
TURSO_DATABASE_URL=$(terraform output -raw turso_database_url) \
TURSO_AUTH_TOKEN=$(terraform output -raw turso_auth_token) \
bun run db:push
```

**2 回目以降**:

```bash
bun run deploy                  # コード
# スキーマを変えたときだけ
bun run db:push
# シークレット・WAF を変えたときだけ
(cd terraform && terraform apply)
```

`terraform apply` は plan を見せてユーザーの承認を得てから実行する。

## 3. 動作確認

```bash
curl -s "https://<worker>/search?busStopId=1"      # 200 または 404 (バス停未登録)
curl -s -o /dev/null -w "%{http_code}\n" https://<worker>/admin   # 許可 IP 外なら 403 (WAF)
```

ユーザーに実機で確認してもらう:
- LINE Developers Console の Webhook「検証」が成功する / LINE で番号を送ると返信が来る
- Alexa シミュレータで `GetNextBusIntent` が応答する
- 初回のみ: `/admin` で `ADMIN_API_TOKEN` を使ってパスキーを登録する

## 4. 報告

実行したコマンドと結果、ユーザーに確認してもらう項目を箇条書きで伝える。
