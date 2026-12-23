"""Property test for classes_needed_to_reach_threshold."""
from hypothesis import given, settings, strategies as st

from app.services.ai_calculations import classes_needed_to_reach_threshold


@st.composite
def present_total(draw):
    total = draw(st.integers(min_value=1, max_value=10_000))
    present = draw(st.integers(min_value=0, max_value=total))
    return present, total


# Feature: ai-assistant, Property 2: Classes needed to reach the threshold is minimal
# **Validates: Requirements 8.2, 8.4**
@settings(max_examples=200)
@given(present_total())
def test_classes_needed_is_minimal(pt):
    present, total = pt
    y = classes_needed_to_reach_threshold(present, total)

    assert y >= 0
    assert 4 * (present + y) >= 3 * (total + y)
    if y > 0:
        assert 4 * (present + y - 1) < 3 * (total + y - 1)
    if 4 * present >= 3 * total:
        assert y == 0
    else:
        assert y >= 1
