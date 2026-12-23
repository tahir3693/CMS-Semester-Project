"""Property test for AI question validation (Requirements 2.3, 2.4, 2.6)."""
from hypothesis import HealthCheck, given, settings, strategies as st
from sqlalchemy import func, select

from app.models.ai_chat_log import AIChatLog

URL = "/api/v1/ai/ask"
MAX_LEN = 500

_WS_CHARS = " \t\n\r\x0b\x0c\u00a0\u2003"
_text_chars = st.characters(
    blacklist_categories=("Cs",), blacklist_characters="\x00"
)
_non_ws_chars = st.characters(
    blacklist_categories=("Cs", "Z", "Cc"), blacklist_characters="\x00"
)
_whitespace = st.text(alphabet=_WS_CHARS, max_size=20)

# Blank: empty or whitespace only.
_blank = _whitespace
# Too long after trimming: padding + 501..600 non-blank edges and arbitrary middle.
_too_long = st.builds(
    lambda pad1, core, pad2: pad1 + core + pad2,
    _whitespace,
    st.text(_non_ws_chars, min_size=MAX_LEN + 1, max_size=MAX_LEN + 100),
    _whitespace,
)
_invalid = st.one_of(_blank, _too_long)
# Valid: non-blank, <=500 after trim.
_valid = st.builds(
    lambda pad1, core, pad2: pad1 + core + pad2,
    _whitespace,
    st.text(_non_ws_chars, min_size=1, max_size=MAX_LEN),
    _whitespace,
)


def _log_count(db):
    return db.execute(select(func.count()).select_from(AIChatLog)).scalar_one()


# Feature: ai-assistant, Property 8: Invalid questions are rejected without side effects
@settings(
    max_examples=100,
    deadline=None,
    suppress_health_check=[HealthCheck.function_scoped_fixture],
)
@given(question=_invalid)
def test_invalid_questions_rejected_without_side_effects(
    question, client, db_session, users, fake_gemini, auth_headers
):
    headers = auth_headers("student.a@example.test")
    before = _log_count(db_session)
    calls_before = len(fake_gemini.calls)

    resp = client.post(URL, json={"question": question}, headers=headers)

    assert resp.status_code == 422
    assert len(fake_gemini.calls) == calls_before
    assert _log_count(db_session) == before


# Feature: ai-assistant, Property 8: Invalid questions are rejected without side effects
@settings(
    max_examples=100,
    deadline=None,
    suppress_health_check=[HealthCheck.function_scoped_fixture],
)
@given(question=_valid)
def test_valid_questions_are_accepted(
    question, client, db_session, users, fake_gemini, auth_headers
):
    headers = auth_headers("student.a@example.test")

    resp = client.post(URL, json={"question": question}, headers=headers)

    assert resp.status_code == 200, resp.text
