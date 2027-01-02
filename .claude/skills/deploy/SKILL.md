---
name: deploy
description: Cloudflare Workers への本番デプロイを、チェック → デプロイ → 動作確認の順に進める。ユーザーがデプロイを明示的に頼んだときだけ使う。
disable-model-invocation: true
argument-hint: "[--first] 初回なら --first"
---

本番に影響する操作なので、各ステップの結果を見てから次へ進む。失敗したら止めてユーザーに確認する。
シークレットの値（`.prod.vars`）は読まない・表示しない。

## 1. 事前確認

- `main` ブランチで、リモートと同期していること (`git status -sb`)
- `/check` が全部通ること
- 前回デプロイ以降に `src/db/schema.ts` が変わっているか (`git log --oneline -- src/db/schema.ts`)
- シークレット (`src/types.ts` の `Env`) が増えていないか

## 2. デプロイ

**初回 (`--first`)**: ユーザーに `turso auth login`・`bunx wrangler login`・`.prod.vars` の記入を済ませてもらい、

```bash
bun run setup     # DB 作成 → スキーマ → デプロイ → シークレット
```

**2 回目以降**:

```bash
bun run deploy                  # コード
bun run setup                   # スキーマを変えたとき (db:push を含む)
bun run setup --secrets-only    # シークレットを変えたとき
bun run alexa:deploy            # alexa/ (スキル定義) を変えたとき。初回は bunx ask-cli configure が必要
```

## 3. 動作確認

```bash
curl -s "https://<worker>.workers.dev/search?busStopId=1"    # 200、またはバス停未登録なら 404
curl -s "https://<worker>.workers.dev/admin/api/auth/status"  # {"registered":...}
```

ユーザーに実機で確認してもらう:
- 初回のみ: `/admin` で `.prod.vars` の `ADMIN_API_TOKEN` を使ってパスキーを登録
- setup の出力で LINE の「テスト送信 OK」が出ている / LINE で番号を送るとカードが返る
- Alexa シミュレータで `GetNextBusIntent` が応答する

## 4. 報告

実行したコマンドと結果、ユーザーに確認してもらう項目を箇条書きで伝える。
