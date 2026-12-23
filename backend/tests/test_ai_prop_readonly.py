"""Property test for the AI ask endpoint: asking only writes a Chat_Log."""
from hypothesis import HealthCheck, given, settings, strategies as st
from sqlalchemy import func, select

from app.database import Base
from app.models.ai_chat_log import AIChatLog

# Feature: ai-assistant, Property 12: Asking a question only writes a Chat_Log

_question = st.text(
    alphabet=st.characters(blacklist_categories=("Cs", "Cc", "Zs", "Zl", "Zp")),
    min_size=1,
    max_size=100,
)
_role_key = st.sampled_from(["student_a", "student_b", "faculty", "hostel_admin"])


def _snapshot(db):
    """Return {table_name: sorted row reprs} for every table except ai_chat_logs."""
    snap = {}
    for table in Base.metadata.sorted_tables:
        if table.name == "ai_chat_logs":
            continue
        rows = db.execute(select(table)).all()
        snap[table.name] = sorted(repr(tuple(r)) for r in rows)
    return snap


@settings(
    max_examples=100,
    deadline=None,
    suppress_health_check=[HealthCheck.function_scoped_fixture],
)
@given(question=_question, role_key=_role_key)
def test_ask_only_writes_one_chat_log(
    question, role_key, client, db_session, users, fake_gemini, auth_headers
):
    """**Validates: Requirements 13.1, 13.2**"""
    headers = auth_headers(users[role_key].email)  # login before snapshot

    def log_count():
        return db_session.scalar(select(func.count()).select_from(AIChatLog))

    before_tables = _snapshot(db_session)
    before_logs = log_count()

    resp = client.post("/api/v1/ai/ask", json={"question": question}, headers=headers)
    assert resp.status_code == 200, resp.text

    assert _snapshot(db_session) == before_tables
    assert log_count() == before_logs + 1
