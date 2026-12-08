#!/bin/bash
# 위험 명령 차단 — Claude와 Codex의 PreToolUse[Bash]
# 둘 다 도구 입력을 stdin JSON으로 넘기고, exit 2일 때만 실행을 막는다.

COMMAND=$(jq -r '.tool_input.command // empty')

PATTERN='rm[[:space:]]+-(rf|fr|Rf|fR)|rm[[:space:]]+-[rR][[:space:]]+-f|rm[[:space:]]+-f[[:space:]]+-[rR]'
PATTERN="$PATTERN"'|git[[:space:]]+push[[:space:]].*(--force|-f([[:space:]]|$))'
PATTERN="$PATTERN"'|git[[:space:]]+reset[[:space:]]+--hard|DROP[[:space:]]+TABLE'

if printf '%s' "$COMMAND" | grep -qE "$PATTERN"; then
  echo 'BLOCKED: 위험한 명령어가 감지되었습니다.' >&2
  exit 2
fi
exit 0
