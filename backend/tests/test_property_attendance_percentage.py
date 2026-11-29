"""Property test for the attendance percentage service function."""

from decimal import ROUND_HALF_UP, Decimal

from hypothesis import given, settings
from hypothesis import strategies as st

from app.services.attendance import attendance_percentage


@st.composite
def present_and_total(draw):
    total = draw(st.integers(min_value=0, max_value=10_000))
    present = draw(st.integers(min_value=0, max_value=total))
    return present, total


# Feature: dashboards, Property 1: Attendance percentage is present/total scaled to 100, rounded to 2 decimals, bounded
# **Validates: Requirements 2.1, 2.2, 2.5**
@settings(max_examples=100)
@given(pair=present_and_total())
def test_attendance_percentage_is_scaled_rounded_and_bounded(pair):
    present, total = pair
    result = attendance_percentage(present, total)

    if total == 0:
        assert result == Decimal("0.00")
    else:
        expected = (Decimal(present) * 100 / Decimal(total)).quantize(
            Decimal("0.01"), rounding=ROUND_HALF_UP
        )
        assert result == expected

    assert Decimal("0.00") <= result <= Decimal("100.00")
    assert result == result.quantize(Decimal("0.01"))
