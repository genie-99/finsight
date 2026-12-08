"""block-dangerous.sh 테스트. 막을 때는 exit 2여야 실제로 차단된다."""

import json
import subprocess
from pathlib import Path

import pytest

ROOT = Path(__file__).parent.parent
HOOK = ROOT / "scripts" / "hooks" / "block-dangerous.sh"


def run_hook(command: str) -> int:
    payload = json.dumps({"tool_name": "Bash", "tool_input": {"command": command}})
    return subprocess.run(["bash", str(HOOK)], input=payload, capture_output=True, text=True).returncode


@pytest.mark.parametrize("command", [
    "rm -rf src",
    "rm -fr src",
    "rm -r -f src",
    "git push --force",
    "git push origin main --force",
    "git push -f origin main",
    "git reset --hard HEAD~1",
    "psql -c 'DROP TABLE transactions'",
])
def test_blocks(command):
    assert run_hook(command) == 2


@pytest.mark.parametrize("command", [
    "npm run build",
    "rm notes.txt",
    "git push origin docs/mvp-plan",
    "git reset HEAD -- phases/1-mock/index.json",
])
def test_allows(command):
    assert run_hook(command) == 0


@pytest.mark.parametrize("config", [".claude/settings.json", ".codex/hooks.json"])
def test_every_hook_has_a_name(config):
    hooks = json.loads((ROOT / config).read_text(encoding="utf-8"))["hooks"]
    names = [h.get("statusMessage") for groups in hooks.values() for g in groups for h in g["hooks"]]
    assert sorted(names) == sorted(["위험 명령 차단", "TDD 검사", "lint, build, test 확인"])
