"""Unit tests for app.services.grade (Requirements 6.1, 6.3, 19.11)."""

from decimal import Decimal

import pytest

from app.services.grade import calculate_grade, course_percentage


@pytest.mark.parametrize(
    ("percentage", "expected"),
    [
        ("85.00", "A"),
        ("84.99", "B"),
        ("70.00", "B"),
        ("69.99", "C"),
        ("60.00", "C"),
        ("59.99", "D"),
        ("50.00", "D"),
        ("49.99", "F"),
    ],
)
def test_calculate_grade_boundaries(percentage, expected):
    assert calculate_grade(Decimal(percentage)) == expected


def test_course_percentage_zero_max_score_returns_zero():
    assert course_percentage([(Decimal("0"), Decimal("0"))]) == Decimal("0.00")
    assert course_percentage([]) == Decimal("0.00")


def test_course_percentage_rounds_half_up():
    # 1 / 800 * 100 = 0.125 -> 0.13 with ROUND_HALF_UP (banker's rounding gives 0.12)
    result = course_percentage([(Decimal("1"), Decimal("800"))])
    assert result == Decimal("0.13")


def test_course_percentage_sums_pairs():
    result = course_percentage([(Decimal("8"), Decimal("10")), (Decimal("17"), Decimal("20"))])
    assert result == Decimal("83.33")
