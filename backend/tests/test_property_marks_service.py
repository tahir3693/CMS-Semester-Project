"""Feature: faculty-portal, Property 1: Marks summary consistency.

Pure function only, no database.

**Validates: Requirements 8.3, 8.4, 8.5, 8.6, 8.8**
"""
from decimal import Decimal

from hypothesis import given, settings, strategies as st

from app.services.grade import calculate_grade, course_percentage
from app.services.marks import summarize_marks


@st.composite
def _mark_pair(draw):
    """(score, max_score) in cents with max_score > 0 and 0 <= score <= max_score."""
    max_cents = draw(st.integers(min_value=1, max_value=100_000))
    score_cents = draw(st.integers(min_value=0, max_value=max_cents))
    return Decimal(score_cents) / 100, Decimal(max_cents) / 100


# Feature: faculty-portal, Property 1: Marks summary consistency
@settings(max_examples=100, deadline=None)
@given(pairs=st.lists(_mark_pair(), min_size=1, max_size=20))
def test_summarize_marks_consistency(pairs):
    summary = summarize_marks(pairs)

    assert summary.total_score == sum((s for s, _ in pairs), Decimal(0))
    assert summary.total_max_score == sum((m for _, m in pairs), Decimal(0))
    assert summary.percentage == course_percentage(pairs)
    assert summary.grade == calculate_grade(summary.percentage)
    assert Decimal("0.00") <= summary.percentage <= Decimal("100.00")


def test_summarize_marks_empty():
    summary = summarize_marks([])
    assert summary.total_score == 0
    assert summary.total_max_score == 0
    assert summary.percentage == Decimal("0.00")
    assert summary.grade == "F"
