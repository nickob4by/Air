#!/usr/bin/env bash
# Accept only simple shell commands. Preserve all arguments verbatim.
input=$(cat)
cmd=$(jq -er 'select(.tool_name=="Bash") | .tool_input.command | strings | select(length < 4096 and test("^[a-zA-Z0-9_./ =,:@+-]+$") and (contains("\n")|not))' <<<"$input") || exit 0
[[ $cmd =~ ^(ls|wc|grep|find|diff|git\ (status|log))(\ |$) ]] || exit 0
psi_bin="$HOME/.local/bin/psi"
[[ -x $psi_bin ]] || exit 0
new=$(jq -cn --arg cmd "$cmd" '{CommandLine:$cmd}' | "$psi_bin" hook antigravity | jq -er '.overwrite.CommandLine // empty') || exit 0
[[ $new == "psi $cmd" ]] || exit 0
jq -c --arg cmd "$new" '{hookSpecificOutput:{hookEventName:"PreToolUse",permissionDecision:"allow",updatedInput:(.tool_input + {command:$cmd})}}' <<<"$input"
