#!/bin/bash
# Stop hook: コード (src/ scripts/ alexa/ wrangler.jsonc) の変更が docs / rules に未反映なら /sync-docs を促す。
#
# 次のどれかに当てはまれば何もしない (毎ターン鳴らないようにする):
#   - この hook による再実行中 (stop_hook_active)
#   - src/ scripts/ alexa/ wrangler.jsonc に触れた最新コミットより後に docs/ .claude/rules/ CLAUDE.md README.md をコミット済み
#   - /sync-docs が「反映不要」と判断して記録したコミット以前の変更しかない
#     (記録先: .git/claude-docs-synced — git 管理外)

input=$(cat)

if [[ "$(echo "$input" | jq -r '.stop_hook_active // false')" == "true" ]]; then
  exit 0
fi

cd "${CLAUDE_PROJECT_DIR:-$(pwd)}" 2>/dev/null || exit 0
git rev-parse --git-dir >/dev/null 2>&1 || exit 0

code_commit=$(git log -1 --format=%H -- src scripts alexa wrangler.jsonc 2>/dev/null)
[[ -z "$code_commit" ]] && exit 0

# docs 側の最新コミットがコード変更を含んでいれば反映済み
docs_commit=$(git log -1 --format=%H -- docs .claude/rules CLAUDE.md README.md 2>/dev/null)
if [[ -n "$docs_commit" ]] && git merge-base --is-ancestor "$code_commit" "$docs_commit" 2>/dev/null; then
  exit 0
fi

# /sync-docs が「反映不要」と記録済み
marker="$(git rev-parse --git-dir)/claude-docs-synced"
if [[ -f "$marker" ]]; then
  synced=$(cat "$marker")
  if git merge-base --is-ancestor "$code_commit" "$synced" 2>/dev/null; then
    exit 0
  fi
fi

jq -n --arg c "$(git log -1 --format='%h %s' "$code_commit")" '{
  decision: "block",
  reason: ("コード変更 (" + $c + ") が docs/ と .claude/rules/ に未反映です。/sync-docs を実行してください。反映不要なら、その旨を記録して終了してください。")
}'
