"""review_gate.py의 판정 규칙을 확인한다."""

import json
import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).parent))
from review_gate import decide


def result(**counts):
    base = {"critical": 0, "major": 0, "minor": 0, "nit": 0, "failed_dimensions": 0}
    return json.dumps({**base, **counts})


@pytest.mark.parametrize("counts, action", [
    ({}, "merge"),
    ({"nit": 3}, "merge"),
    ({"minor": 1}, "approve"),
    ({"minor": 2, "nit": 5}, "approve"),
    ({"major": 1}, "hold"),
    ({"critical": 1}, "hold"),
    ({"critical": 1, "major": 1, "minor": 1, "nit": 1}, "hold"),
    ({"failed_dimensions": 1}, "hold"),
    ({"nit": 1, "failed_dimensions": 1}, "hold"),
])
def test_severity_decides_action(counts, action):
    assert decide(result(**counts), "success")[0] == action


@pytest.mark.parametrize("checks", ["failure", "cancelled", "skipped", ""])
def test_nothing_passes_without_checks(checks):
    assert decide(result(), checks)[0] == "hold"
    assert decide(result(minor=1), checks)[0] == "hold"


@pytest.mark.parametrize("raw", [
    "", "{}", "null", "[]", "not json",
    '{"critical": 0, "major": 0, "minor": 0, "nit": 0}',
    result(major="0"), result(major=None), result(major=False), result(major=-1), result(major=0.5),
])
def test_unreadable_result_is_held(raw):
    assert decide(raw, "success")[0] == "hold"
