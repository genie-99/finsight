"""AI 리뷰의 심각도 집계로 PR을 병합할지, 승인만 할지, 막을지 정한다.

.github/workflows/review-code.yml의 gate job이 부른다. 규칙의 설명은
.claude/skills/review-code/criteria.md의 "판정"에 있다.
결과를 확실히 읽지 못하면 항상 막는다(hold).
"""

import json
import os

FIELDS = ("critical", "major", "minor", "nit", "failed_dimensions")


def decide(raw: str, checks: str) -> tuple[str, str]:
    """(merge | approve | hold, 이유)를 돌려준다."""
    try:
        data = json.loads(raw)
    except ValueError:
        return "hold", "리뷰 결과를 읽지 못함"
    # type()으로 비교한다. isinstance는 True/False도 정수로 본다.
    if not isinstance(data, dict) or any(
        type(data.get(field)) is not int or data[field] < 0 for field in FIELDS
    ):
        return "hold", "리뷰 결과를 읽지 못함"

    counts = "Critical {critical}, Major {major}, Minor {minor}, Nit {nit}".format(**data)
    if data["critical"] or data["major"]:
        return "hold", counts
    if data["failed_dimensions"]:
        return "hold", f"검토하지 못한 차원 {data['failed_dimensions']}개"
    if checks != "success":
        return "hold", "lint, build, test를 통과하지 못함"
    if data["minor"]:
        return "approve", counts
    return "merge", counts


if __name__ == "__main__":
    action, reason = decide(os.environ.get("RESULT", ""), os.environ.get("CHECKS", ""))
    print(f"action={action}")
    print(f"reason={reason}")
