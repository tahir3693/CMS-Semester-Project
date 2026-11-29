"""Unit tests for the attendance service (Requirements 2.2, 2.4, 18.9)."""
from decimal import Decimal
from types import SimpleNamespace

from app.services.attendance import attendance_percentage, summarize


def _rows(*statuses):
    return [SimpleNamespace(status=s) for s in statuses]


def test_total_zero_returns_zero_percent():
    assert attendance_percentage(0, 0) == Decimal("0.00")
    counts = summarize([])
    assert counts.total == 0
    assert counts.percentage == Decimal("0.00")


def test_leave_counts_in_total_but_not_present():
    counts = summarize(_rows("present", "leave", "leave", "absent"))
    assert (counts.present, counts.absent, counts.leave) == (1, 1, 2)
    assert counts.total == 4
    assert counts.percentage == Decimal("25.00")


def test_rounding_one_third():
    assert attendance_percentage(1, 3) == Decimal("33.33")
    assert attendance_percentage(2, 3) == Decimal("66.67")
    assert summarize(_rows("present", "absent", "leave")).percentage == Decimal("33.33")
