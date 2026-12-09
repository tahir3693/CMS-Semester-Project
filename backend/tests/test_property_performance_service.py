"""Property test for classify_performance.

Feature: faculty-portal, Property 2: Performance classification matches the rule

**Validates: Requirements 12.2, 12.3, 12.4, 12.5, 12.8, 12.9**
"""

from decimal import Decimal

from hypothesis import given, settings, strategies as st

from app.services.performance import classify_performance

# Percentages with two decimals in [0, 100], with boundary values over-weighted.
_boundaries = st.sampled_from(
    [
        Decimal("0"),
        Decimal("49.99"),
        Decimal("50"),
        Decimal("59.99"),
        Decimal("60"),
        Decimal("74.99"),
        Decimal("75"),
        Decimal("79.99"),
        Decimal("80"),
        Decimal("100"),
    ]
)
_any_pct = st.integers(min_value=0, max_value=10000).map(
    lambda n: Decimal(n) / Decimal(100)
)
_pct_or_none = st.one_of(st.none(), _boundaries, _any_pct)


def _oracle(attendance, marks):
    """Independent restatement of the rule using hundredths (integers)."""
    a = None if attendance is None else int(attendance * 100)
    m = None if marks is None else int(marks * 100)
    at_risk = (a is not None and a < 7500) or (m is not None and m < 5000)
    attention = (a is not None and 7500 <= a < 8000) or (
        m is not None and 5000 <= m < 6000
    )
    if at_risk:
        return "At Risk"
    if attention:
        return "Needs Attention"
    return "Normal"


@settings(max_examples=200, deadline=None)
@given(attendance=_pct_or_none, marks=_pct_or_none)
def test_classify_performance_matches_rule(attendance, marks):
    first = classify_performance(attendance, marks)
    assert first == _oracle(attendance, marks)
    # Determinism: same inputs, same status.
    assert classify_performance(attendance, marks) == first
