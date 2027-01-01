## 変更内容

<!-- このPRで何をしたか、なぜしたかを説明してください -->

-
-

## 変更の種類

- [ ] 新機能
- [ ] バグ修正
- [ ] リファクタリング
- [ ] ドキュメント
- [ ] セットアップ / 設定変更
- [ ] その他（　　　　　）

## 動作確認

<!-- どのように動作確認したかを記述してください -->

- [ ] `bunx tsc --noEmit` がパスする
- [ ] `bun run lint` がパスする
- [ ] `bun run test` がパスする
- [ ]

## 確認事項

- [ ] 新しいシークレットを追加した場合、`src/types.ts` / `scripts/setup.ts` / `.prod.vars.example`・`.dev.vars.example` を更新した
- [ ] ハンドラのシグネチャが `(req: IRequest, env: Env) => Promise<Response>` になっている
- [ ] `@libsql/client/web` を使用している（Node.js 版は Workers 非対応）
- [ ] JST 時刻の取得に `getJSTTime()` を使用している（直接 `new Date()` を使っていない）
- [ ] DB クエリを `src/repository/` に書いている（ハンドラに直接 Drizzle を書いていない）
- [ ] 仕様・ルールの変更を `docs/` と `.claude/rules/` に反映した（`/sync-docs`）

## 関連 Issue

<!-- 関連する Issue があればリンクしてください -->
