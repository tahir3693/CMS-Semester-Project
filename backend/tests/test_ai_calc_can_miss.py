"""Property test for classes_can_miss."""
from hypothesis import given, settings, strategies as st

from app.services.ai_calculations import classes_can_miss


@st.composite
def attendance(draw):
    total = draw(st.integers(min_value=1, max_value=10_000))
    present = draw(st.integers(min_value=0, max_value=total))
    return present, total


# Feature: ai-assistant, Property 1: Classes-can-miss keeps attendance at or above the threshold
# **Validates: Requirements 8.1, 8.2, 8.4**
@settings(max_examples=200)
@given(attendance())
def test_classes_can_miss_keeps_attendance_at_or_above_threshold(pair):
    present, total = pair
    x = classes_can_miss(present, total)
    assert isinstance(x, int)
    assert x >= 0
    if 4 * present >= 3 * total:
        assert 4 * present >= 3 * (total + x)
        assert 4 * present < 3 * (total + x + 1)
    else:
        assert x == 0
