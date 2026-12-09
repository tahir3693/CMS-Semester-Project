"""Marks totals, percentage and grade for a set of marks."""

from collections.abc import Iterable
from dataclasses import dataclass
from decimal import Decimal

from app.models.mark import Mark
from app.services.grade import calculate_grade, course_percentage


@dataclass(frozen=True)
class MarksSummary:
    total_score: Decimal
    total_max_score: Decimal
    percentage: Decimal
    grade: str


def summarize_marks(
    marks: Iterable[Mark | tuple[Decimal, Decimal]],
) -> MarksSummary:
    """Sum scores and max scores, then derive percentage and grade.

    Accepts Mark objects or (score, max_score) tuples. Empty input gives
    0, 0, 0.00 and grade F.
    """
    pairs: list[tuple[Decimal, Decimal]] = []
    for item in marks:
        if isinstance(item, tuple):
            score, max_score = item
        else:
            score, max_score = item.score, item.max_score
        pairs.append((Decimal(score), Decimal(max_score)))

    total_score = sum((s for s, _ in pairs), Decimal(0))
    total_max = sum((m for _, m in pairs), Decimal(0))
    percentage = course_percentage(pairs)
    return MarksSummary(
        total_score=total_score,
        total_max_score=total_max,
        percentage=percentage,
        grade=calculate_grade(percentage),
    )
