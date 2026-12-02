"""Grade rules. The only place a grade or course percentage is computed."""

from collections.abc import Iterable
from decimal import ROUND_HALF_UP, Decimal

_TWO_PLACES = Decimal("0.01")

# (minimum percentage, grade), checked from highest to lowest.
_GRADE_THRESHOLDS: tuple[tuple[Decimal, str], ...] = (
    (Decimal("85.00"), "A"),
    (Decimal("70.00"), "B"),
    (Decimal("60.00"), "C"),
    (Decimal("50.00"), "D"),
)


def calculate_grade(percentage: Decimal) -> str:
    """Return A, B, C, D or F for a percentage."""
    for minimum, grade in _GRADE_THRESHOLDS:
        if percentage >= minimum:
            return grade
    return "F"


def course_percentage(pairs: Iterable[tuple[Decimal, Decimal]]) -> Decimal:
    """Return sum(score) / sum(max_score) * 100 rounded to 2 decimals.

    Returns 0.00 when the sum of max scores is 0.
    """
    total_score = Decimal(0)
    total_max = Decimal(0)
    for score, max_score in pairs:
        total_score += Decimal(score)
        total_max += Decimal(max_score)
    if total_max <= 0:
        return Decimal("0.00")
    value = total_score * 100 / total_max
    return value.quantize(_TWO_PLACES, rounding=ROUND_HALF_UP)
