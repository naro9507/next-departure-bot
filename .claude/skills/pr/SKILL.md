---
name: pr
description: 現在のブランチの変更から、日本語の Pull Request を作成する。ユーザーが PR の作成を頼んだときに使う。
allowed-tools: Bash(git log:*), Bash(git diff:*), Bash(git status:*), Bash(git push:*), Bash(gh pr create:*), Bash(gh api:*), Read
---

## 1. 前提を確認する

- `/check` が通っていること（通っていなければ先に直す）
- コードを変えたなら `/sync-docs` でドキュメントに反映済みであること
- ブランチがリモートに push 済みであること（未 push なら `git push -u origin <branch>`）

## 2. 変更内容を把握する（並行して実行）

```bash
git fetch origin main
git log --oneline origin/main..HEAD
git diff origin/main...HEAD --stat
git diff origin/main...HEAD
```

## 3. タイトルと本文を書く

- **タイトル**: 日本語で 40 文字以内。変更の本質を一言で（例: `LINE の返信を Flex Message のカードに変更`）
- **本文**: `.github/pull_request_template.md` の見出しに沿って日本語で書く
  - 変更内容: 何を・なぜ（箇条書き）
  - 変更の種類: 該当するものにチェック
  - 動作確認: 実際に実行したチェックとテスト件数。実機で確認していないもの（LINE・Alexa・本番 Turso など）はそう書く
  - 確認事項: 該当する項目にチェック
- 技術用語（Terraform、Cloudflare Workers など）は英語のままでよい

## 4. 作成する

```bash
gh pr create --base main --title "<タイトル>" --body-file <本文ファイル>
```

`gh pr` が使えない環境（GraphQL が禁止されているなど）では REST API を使う:

```bash
gh api repos/{owner}/{repo}/pulls -f base=main -f head=<branch> -f title="<タイトル>" -F body=@<本文ファイル>
```

作成後、PR の URL を表示する。
