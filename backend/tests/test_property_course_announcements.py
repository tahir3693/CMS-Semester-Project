"""Schema-level property test for course announcement text validation (no DB needed).

Feature: faculty-portal, Property 11: Announcement text validation
**Validates: Requirements 10.2, 10.3**
"""
from hypothesis import given, settings, strategies as st
from pydantic import ValidationError

from app.schemas.announcements import CourseAnnouncementIn

# Mix of whitespace-only, padded and ordinary text, with lengths around the limits.
_text = st.one_of(
    st.text(alphabet=" \t\n\r", max_size=10),
    # Pydantic trims Unicode White_Space; Python's str.strip() also trims \x1c-\x1f.
    # Exclude control characters so the oracle matches the schema.
    st.text(st.characters(blacklist_categories=("Cc", "Cs")), max_size=300),
    st.builds(lambda n, pad: pad + "x" * n + pad, st.integers(195, 205), st.sampled_from(["", " ", "\n  "])),
    st.builds(lambda n, pad: pad + "y" * n + pad, st.integers(4995, 5005), st.sampled_from(["", " ", "\t "])),
)


def _valid(title, body):
    t, b = title.strip(), body.strip()
    return 1 <= len(t) <= 200 and 1 <= len(b) <= 5000


# Feature: faculty-portal, Property 11: Announcement text validation
@settings(max_examples=200, deadline=None)
@given(title=_text, body=_text)
def test_announcement_text_validation(title, body):
    try:
        parsed = CourseAnnouncementIn(title=title, body=body)
    except ValidationError:
        assert not _valid(title, body)
    else:
        assert _valid(title, body)
        assert parsed.title == title.strip()
        assert parsed.body == body.strip()
