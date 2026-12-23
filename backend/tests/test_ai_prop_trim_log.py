"""Property test for the AI ask endpoint: trim, forward, log once."""
from hypothesis import HealthCheck, given, settings, strategies as st
from sqlalchemy import func, select

from app.models.ai_chat_log import AIChatLog

# Feature: ai-assistant, Property 9: The question is trimmed, forwarded, and logged once

_core = st.text(
    alphabet=st.characters(blacklist_categories=("Cs", "Cc", "Zs", "Zl", "Zp")),
    min_size=1,
    max_size=100,
)
_pad = st.text(alphabet=" \t\n\r", max_size=20)


@settings(
    max_examples=100,
    deadline=None,
    suppress_health_check=[HealthCheck.function_scoped_fixture],
)
@given(core=_core, lead=_pad, trail=_pad)
def test_question_trimmed_forwarded_and_logged_once(
    core, lead, trail, client, db_session, users, fake_gemini, auth_headers
):
    """**Validates: Requirements 2.5, 12.1**"""
    user = users["student_a"]
    headers = auth_headers(user.email)
    fake_gemini.calls.clear()

    def count():
        return db_session.scalar(select(func.count()).select_from(AIChatLog))

    before = count()
    resp = client.post(
        "/api/v1/ai/ask", json={"question": lead + core + trail}, headers=headers
    )
    assert resp.status_code == 200, resp.text

    assert [c["question"] for c in fake_gemini.calls] == [core]
    assert count() == before + 1

    row = db_session.scalars(
        select(AIChatLog).order_by(AIChatLog.id.desc()).limit(1)
    ).one()
    assert row.user_id == user.id
    assert row.question == core
    assert row.answer == resp.json()["answer"]
