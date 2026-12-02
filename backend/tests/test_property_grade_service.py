"""Feature: student-portal, Properties 6 and 7: Grade_Service.

Pure functions only, no database.

**Validates: Requirements 6.1, 6.2, 6.3, 6.5**
"""
import math
from decimal import Decimal
from fractions import Fraction

from hypothesis import given, settings, strategies as st

from app.services.grade import calculate_grade, course_percentage

_GRADES = ("A", "B", "C", "D", "F")
_RANK = {g: i for i, g in enumerate(_GRADES)}  # lower index = better grade

# Amounts with 2 decimal places, built from integer cents.
_cents = st.integers(min_value=0, max_value=100_000)
_pairs = st.lists(st.tuples(_cents, _cents), max_size=20)

# Every percentage from 0.00 to 100.00 in 0.01 steps.
_percentages = st.integers(min_value=0, max_value=10_000).map(
    lambda n: Decimal(n) / 100
)


def _expected_percentage(pairs: list[tuple[int, int]]) -> Decimal:
    total_score = sum(s for s, _ in pairs)
    total_max = sum(m for _, m in pairs)
    if total_max == 0:
        return Decimal("0.00")
    # Exact value in hundredths of a percent, rounded half up with integers.
    exact = Fraction(total_score * 100 * 100, total_max)
    hundredths = math.floor(exact + Fraction(1, 2))
    return Decimal(hundredths) / 100


# Feature: student-portal, Property 6: Course percentage formula
@settings(max_examples=100, deadline=None)
@given(pairs=_pairs)
def test_course_percentage_formula(pairs):
    decimal_pairs = [(Decimal(s) / 100, Decimal(m) / 100) for s, m in pairs]

    result = course_percentage(decimal_pairs)

    expected = _expected_percentage(pairs)
    assert result == expected
    assert result.as_tuple().exponent == -2
    if sum(m for _, m in pairs) == 0:
        assert result == Decimal("0.00")


# Feature: student-portal, Property 7: Grade calculation is total and monotonic
@settings(max_examples=100, deadline=None)
@given(p1=_percentages, p2=_percentages)
def test_grade_is_total_and_monotonic(p1, p2):
    low, high = min(p1, p2), max(p1, p2)

    low_grade = calculate_grade(low)
    high_grade = calculate_grade(high)

    assert low_grade in _GRADES
    assert high_grade in _GRADES
    # A higher percentage never yields a worse grade.
    assert _RANK[high_grade] <= _RANK[low_grade]
