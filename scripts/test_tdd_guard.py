"""tdd-guard.sh 테스트. Claude(file_path)와 Codex(apply_patch) 입력을 모두 검증한다."""

import json
import shutil
import subprocess
import tempfile
from pathlib import Path

import pytest

GUARD = Path(__file__).parent / "hooks" / "tdd-guard.sh"


@pytest.fixture
def project():
    # 가드는 경로에 "test"가 들어가면 통과시키므로 pytest의 tmp_path를 쓸 수 없다.
    root = Path(tempfile.mkdtemp(prefix="guard-")).resolve()
    subprocess.run(["git", "init", "-q", str(root)], check=True)
    (root / "package.json").write_text("{}")
    (root / "src" / "lib").mkdir(parents=True)
    yield root
    shutil.rmtree(root)


def run_guard(root: Path, tool_name: str, tool_input: dict) -> str:
    """차단 사유를 돌려준다. 통과하면 빈 문자열."""
    payload = {"cwd": str(root), "tool_name": tool_name, "tool_input": tool_input}
    r = subprocess.run(["bash", str(GUARD)], input=json.dumps(payload),
                       cwd=root, capture_output=True, text=True)
    assert r.returncode == 0, r.stderr
    if not r.stdout.strip():
        return ""
    out = json.loads(r.stdout)["hookSpecificOutput"]
    assert out["permissionDecision"] == "deny"
    return out["permissionDecisionReason"]


def codex(root: Path, *headers: str) -> str:
    patch = "\n".join(["*** Begin Patch", *(f"{h}\n+x" for h in headers), "*** End Patch"])
    return run_guard(root, "apply_patch", {"command": patch})


def test_claude_denies_without_test(project):
    assert "parse" in run_guard(project, "Write", {"file_path": str(project / "src/lib/parse.ts")})


def test_claude_allows_with_test(project):
    (project / "src/lib/parse.test.ts").write_text("")
    assert run_guard(project, "Write", {"file_path": str(project / "src/lib/parse.ts")}) == ""


@pytest.mark.parametrize("action", ["Add", "Update"])
def test_codex_denies_without_test(project, action):
    assert "parse" in codex(project, f"*** {action} File: src/lib/parse.ts")


def test_codex_allows_with_test(project):
    (project / "src/lib/parse.test.ts").write_text("")
    assert codex(project, "*** Add File: src/lib/parse.ts") == ""


def test_codex_checks_every_file_in_patch(project):
    reason = codex(project, "*** Add File: README.md", "*** Add File: src/lib/sum.ts")
    assert "sum" in reason


def test_codex_checks_move_target(project):
    (project / "src/lib/old.test.ts").write_text("")
    reason = codex(project, "*** Update File: src/lib/old.ts\n*** Move to: src/lib/renamed.ts")
    assert "renamed" in reason


def test_codex_absolute_path_with_space(project):
    assert "my file" in codex(project, f"*** Add File: {project}/src/lib/my file.ts")


@pytest.mark.parametrize("header", [
    "*** Add File: src/lib/parse.test.ts",
    "*** Add File: types/card.ts",
    "*** Add File: .codex/run.js",
    "*** Delete File: src/lib/parse.ts",
])
def test_codex_allows_exempt(project, header):
    assert codex(project, header) == ""


def test_skips_before_scaffolding(project):
    (project / "package.json").unlink()
    assert codex(project, "*** Add File: src/lib/parse.ts") == ""
