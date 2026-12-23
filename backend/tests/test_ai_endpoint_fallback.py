"""POST /api/v1/ai/ask: fallback, logging and smoke checks.

Requirements 3.1, 3.3, 7.1, 8.5, 11.1-11.4, 12.2-12.6, 14.2, 14.4, 19.6.
"""
import json
from datetime import date, timedelta
from pathlib import Path

import pytest
from sqlalchemy import func, select

from app.ai.assistant import FALLBACK_MESSAGE, GoogleGeminiClient, get_gemini_client
from app.models.ai_chat_log import AIChatLog
from app.models.attendance import Attendance
from app.models.course import Course
from app.models.enrollment import Enrollment

URL = "/api/v1/ai/ask"
QUESTION = "How many classes can I miss?"
STUDENT_EMAIL = "student.a@example.test"
BACKEND_DIR = Path(__file__).resolve().parents[1]
ROOT_DIR = BACKEND_DIR.parent


def _log_rows(db):
    return list(db.scalars(select(AIChatLog).order_by(AIChatLog.id)))


def _ask(client, auth_headers, question=QUESTION):
    return client.post(URL, json={"question": question}, headers=auth_headers(STUDENT_EMAIL))


def _seed_attendance(db, users, present=9, absent=1):
    course = Course(code="CS777", title="Fallback Course", faculty_id=users["faculty"].faculty_row.id)
    db.add(course)
    db.flush()
    student = users["student_a"].student
    db.add(Enrollment(student_id=student.id, course_id=course.id))
    start = date(2024, 1, 1)
    for i in range(present + absent):
        db.add(
            Attendance(
                student_id=student.id,
                course_id=course.id,
                attendance_date=start + timedelta(days=i),
                status="present" if i < present else "absent",
            )
        )
    db.flush()


def _assert_fallback(resp, db, users):
    assert resp.status_code == 200
    assert resp.json() == {"answer": FALLBACK_MESSAGE, "fallback": True}
    rows = _log_rows(db)
    assert len(rows) == 1
    assert rows[0].user_id == users["student_a"].id
    assert rows[0].answer == FALLBACK_MESSAGE
    assert rows[0].question == QUESTION


# --- fallback cases -------------------------------------------------------


@pytest.mark.parametrize(
    "error",
    [RuntimeError("gemini exploded"), TimeoutError("request timed out")],
    ids=["error", "timeout"],
)
def test_client_failure_returns_fallback_and_logs(
    client, db_session, users, auth_headers, fake_gemini, error
):
    fake_gemini.error = error
    resp = _ask(client, auth_headers)
    _assert_fallback(resp, db_session, users)
    assert "gemini exploded" not in resp.text and "timed out" not in resp.text


@pytest.mark.parametrize("reply", ["", "   \n", None], ids=["empty", "whitespace", "none"])
def test_empty_reply_returns_fallback_and_logs(
    client, db_session, users, auth_headers, fake_gemini, reply
):
    fake_gemini.reply = reply
    _assert_fallback(_ask(client, auth_headers), db_session, users)


def test_empty_api_key_returns_fallback_and_logs(client, db_session, users, auth_headers):
    from app.main import app

    app.dependency_overrides[get_gemini_client] = lambda: GoogleGeminiClient("", "gemini-test")
    try:
        resp = _ask(client, auth_headers)
    finally:
        app.dependency_overrides.pop(get_gemini_client, None)
    _assert_fallback(resp, db_session, users)


# --- success shape and logging --------------------------------------------


def test_success_response_shape_and_log(client, db_session, users, auth_headers, fake_gemini):
    resp = _ask(client, auth_headers)
    assert resp.status_code == 200
    assert resp.json() == {"answer": fake_gemini.reply, "fallback": False}
    rows = _log_rows(db_session)
    assert len(rows) == 1
    assert rows[0].answer == fake_gemini.reply


def test_log_commit_failure_still_returns_identical_answer(
    client, db_session, users, auth_headers, fake_gemini, monkeypatch
):
    success = _ask(client, auth_headers)
    assert success.status_code == 200
    # Warm up the token so only the log commit is forced to fail.
    headers = auth_headers(STUDENT_EMAIL)

    def _boom():
        raise RuntimeError("commit failed")

    monkeypatch.setattr(db_session, "commit", _boom)
    failed = client.post(URL, json={"question": QUESTION}, headers=headers)
    monkeypatch.undo()

    assert failed.status_code == 200
    assert failed.json() == success.json()
    assert failed.text == success.text
    assert "commit failed" not in failed.text


def test_chat_log_holds_no_context_data(client, db_session, users, auth_headers, fake_gemini):
    _seed_attendance(db_session, users)
    resp = _ask(client, auth_headers)
    assert resp.status_code == 200
    context_json = fake_gemini.calls[0]["context_json"]
    assert "CS777" in context_json  # context really was built

    rows = _log_rows(db_session)
    assert len(rows) == 1
    stored = {c.name for c in AIChatLog.__table__.columns}
    assert stored == {"id", "user_id", "question", "answer", "created_at"}
    row = rows[0]
    for value in (row.question, row.answer):
        for needle in ("CS777", "TEST-001", "attendance_advice", "classes_can_miss"):
            assert needle not in value


# --- what the client receives ---------------------------------------------


def test_fake_receives_only_strings_and_computed_values(
    client, db_session, users, auth_headers, fake_gemini
):
    _seed_attendance(db_session, users, present=9, absent=1)
    assert _ask(client, auth_headers).status_code == 200

    assert len(fake_gemini.calls) == 1
    call = fake_gemini.calls[0]
    assert set(call) == {"system_prompt", "context_json", "question"}  # no tools/config
    assert all(isinstance(v, str) for v in call.values())

    ctx = json.loads(call["context_json"])
    course = next(c for c in ctx["courses"] if c["code"] == "CS777")
    assert course["attendance"]["percentage"] == "90.00"
    # 4*9 >= 3*(10+x) gives x = 2
    assert course["attendance_advice"] == {
        "has_data": True,
        "classes_can_miss": 2,
        "classes_needed": 0,
    }


# --- smoke checks ----------------------------------------------------------


def test_env_example_lists_gemini_settings():
    text = (ROOT_DIR / ".env.example").read_text(encoding="utf-8")
    keys = {line.split("=", 1)[0].strip() for line in text.splitlines() if "=" in line}
    assert "GEMINI_API_KEY" in keys
    assert "GEMINI_MODEL" in keys


def test_requirements_lists_google_genai():
    lines = (BACKEND_DIR / "requirements.txt").read_text(encoding="utf-8").splitlines()
    names = {
        line.strip().lower().split("=")[0].split("<")[0].split(">")[0].split("[")[0].strip()
        for line in lines
        if line.strip() and not line.strip().startswith("#")
    }
    assert "google-genai" in names


def test_no_route_returns_chat_log_rows():
    from fastapi.routing import APIRoute

    from app.main import app

    for route in app.routes:
        if not isinstance(route, APIRoute):
            continue
        module = route.endpoint.__module__
        if module == "app.routers.ai":
            # Only the ask endpoint exists and it returns answer + fallback only.
            assert route.path.endswith("/ai/ask")
            assert route.methods == {"POST"}
            assert set(route.response_model.model_fields) == {"answer", "fallback"}
            continue
        source = Path(__import__(module, fromlist=["x"]).__file__).read_text(encoding="utf-8")
        assert "AIChatLog" not in source and "ai_chat_logs" not in source, route.path
