"""Unit tests for classify_performance boundaries (Requirement 15.9)."""

from decimal import Decimal

import pytest

from app.services.performance import classify_performance

D = Decimal
GOOD_ATT = D("90")
GOOD_MARKS = D("90")


@pytest.mark.parametrize(
    "attendance, expected",
    [
        ("74.99", "At Risk"),
        ("75", "Needs Attention"),
        ("79.99", "Needs Attention"),
        ("80", "Normal"),
    ],
)
def test_attendance_boundaries(attendance, expected):
    assert classify_performance(D(attendance), GOOD_MARKS) == expected


@pytest.mark.parametrize(
    "marks, expected",
    [
        ("49.99", "At Risk"),
        ("50", "Needs Attention"),
        ("59.99", "Needs Attention"),
        ("60", "Normal"),
    ],
)
def test_marks_boundaries(marks, expected):
    assert classify_performance(GOOD_ATT, D(marks)) == expected


def test_both_none_is_normal():
    assert classify_performance(None, None) == "Normal"


def test_null_attendance_uses_marks_only():
    assert classify_performance(None, D("49.99")) == "At Risk"
    assert classify_performance(None, D("55")) == "Needs Attention"
    assert classify_performance(None, D("60")) == "Normal"


def test_null_marks_uses_attendance_only():
    assert classify_performance(D("74.99"), None) == "At Risk"
    assert classify_performance(D("77"), None) == "Needs Attention"
    assert classify_performance(D("80"), None) == "Normal"


def test_at_risk_wins_over_needs_attention():
    assert classify_performance(D("77"), D("40")) == "At Risk"
    assert classify_performance(D("70"), D("55")) == "At Risk"
