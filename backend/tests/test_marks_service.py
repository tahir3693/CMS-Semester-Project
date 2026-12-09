"""Unit tests for summarize_marks (Requirement 15.8)."""

from decimal import Decimal

import pytest

from app.models.mark import Mark
from app.services.marks import summarize_marks


def _mark(score: str, max_score: str, published: bool = True) -> Mark:
    return Mark(
        student_id=1,
        course_id=1,
        assessment_type="quiz",
        score=Decimal(score),
        max_score=Decimal(max_score),
        is_published=published,
    )


def test_no_marks_gives_zeroes_and_grade_f():
    result = summarize_marks([])
    assert result.total_score == Decimal(0)
    assert result.total_max_score == Decimal(0)
    assert result.percentage == Decimal("0.00")
    assert result.grade == "F"


def test_published_and_unpublished_mix():
    marks = [
        _mark("8", "10", published=True),
        _mark("20", "40", published=False),
        _mark("40", "50", published=True),
    ]
    # The function sums whatever it is given.
    everything = summarize_marks(marks)
    assert everything.total_score == Decimal("68")
    assert everything.total_max_score == Decimal("100")
    assert everything.percentage == Decimal("68.00")
    assert everything.grade == "C"

    # Callers pass only published marks for student-facing results.
    published = summarize_marks([m for m in marks if m.is_published])
    assert published.total_score == Decimal("48")
    assert published.total_max_score == Decimal("60")
    assert published.percentage == Decimal("80.00")
    assert published.grade == "B"


def test_percentage_is_rounded_half_up_to_two_places():
    # 2/3 * 100 = 66.666...
    result = summarize_marks([(Decimal("2"), Decimal("3"))])
    assert result.percentage == Decimal("66.67")
    # 1/8 * 100 = 12.5 exactly; 1/16 * 100 = 6.25 (no rounding needed)
    # 1/3 * 100 = 33.333...
    assert summarize_marks([(Decimal("1"), Decimal("3"))]).percentage == Decimal("33.33")
    # 0.005 boundary: 1 / 200 * 100 = 0.5 ; 1.005/100 -> 1.005 rounds half up to 1.01
    assert summarize_marks([(Decimal("1.005"), Decimal("100"))]).percentage == Decimal("1.01")


@pytest.mark.parametrize(
    ("score", "expected"),
    [
        ("49.99", "F"),
        ("50", "D"),
        ("59.99", "D"),
        ("60", "C"),
        ("69.99", "C"),
        ("70", "B"),
        ("84.99", "B"),
        ("85", "A"),
        ("100", "A"),
    ],
)
def test_grade_boundaries(score: str, expected: str):
    result = summarize_marks([_mark(score, "100")])
    assert result.grade == expected
