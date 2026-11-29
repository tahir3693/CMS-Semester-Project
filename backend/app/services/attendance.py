"""Attendance percentage logic. The only place a percentage is computed."""

from collections.abc import Iterable
from dataclasses import dataclass
from decimal import ROUND_HALF_UP, Decimal
from typing import Any

_TWO_PLACES = Decimal("0.01")


def attendance_percentage(present: int, total: int) -> Decimal:
    """Return present / total * 100 rounded to 2 decimals; 0.00 when total is 0."""
    if total <= 0:
        return Decimal("0.00")
    value = Decimal(present) * 100 / Decimal(total)
    return value.quantize(_TWO_PLACES, rounding=ROUND_HALF_UP)


@dataclass(frozen=True)
class AttendanceCounts:
    present: int
    absent: int
    leave: int
    total: int
    percentage: Decimal


def summarize(rows: Iterable[Any]) -> AttendanceCounts:
    """Count attendance rows (objects with a ``status`` attribute).

    ``leave`` counts toward total but not toward present.
    """
    present = absent = leave = 0
    for row in rows:
        status = row.status
        if status == "present":
            present += 1
        elif status == "absent":
            absent += 1
        elif status == "leave":
            leave += 1
    total = present + absent + leave
    return AttendanceCounts(
        present=present,
        absent=absent,
        leave=leave,
        total=total,
        percentage=attendance_percentage(present, total),
    )
