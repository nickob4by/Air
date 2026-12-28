#!/usr/bin/env bash
set -eu
file="${CODEX_HOME:-$HOME/.codex}/hooks.json"
hook="bash '$HOME/Projects/psi/codex-hook.sh'"
tmp=$(mktemp "$file.XXXXXX")
trap 'rm -f "$tmp"' EXIT
jq -e --arg hook "$hook" '
  (.hooks.PreToolUse[] | select(.matcher=="Bash") | .hooks[] | select(.command=="rtk hook codex")) |= (.command=$hook | .timeout=10)
  | if any(.hooks.PreToolUse[].hooks[]; .command==$hook) then . else error("Expected RTK hook missing") end' "$file" > "$tmp"
cmp -s "$tmp" "$file" && exit 0
cp -p "$file" "$file.bak.$(date +%s)"
mv "$tmp" "$file"
