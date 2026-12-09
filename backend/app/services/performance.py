"""Student performance classification. The only place the rule lives."""

from decimal import Decimal
from typing import Literal

AT_RISK_ATTENDANCE_BELOW = Decimal("75")
NEEDS_ATTENTION_ATTENDANCE_BELOW = Decimal("80")
AT_RISK_MARKS_BELOW = Decimal("50")
NEEDS_ATTENTION_MARKS_BELOW = Decimal("60")

PerformanceStatus = Literal["Normal", "Needs Attention", "At Risk"]


def classify_performance(
    attendance_pct: Decimal | None, marks_pct: Decimal | None
) -> PerformanceStatus:
    """Classify a student from attendance and marks percentages.

    At Risk: attendance < 75 or marks < 50.
    Needs Attention (not At Risk): 75 <= attendance < 80 or 50 <= marks < 60.
    Normal: otherwise.

    An input that is None (no data) is skipped, so it never triggers a status.
    Pure function: no I/O, same inputs always give the same result.
    """
    if (attendance_pct is not None and attendance_pct < AT_RISK_ATTENDANCE_BELOW) or (
        marks_pct is not None and marks_pct < AT_RISK_MARKS_BELOW
    ):
        return "At Risk"
    if (
        attendance_pct is not None and attendance_pct < NEEDS_ATTENTION_ATTENDANCE_BELOW
    ) or (marks_pct is not None and marks_pct < NEEDS_ATTENTION_MARKS_BELOW):
        return "Needs Attention"
    return "Normal"
