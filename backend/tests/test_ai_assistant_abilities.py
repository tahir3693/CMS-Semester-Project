"""AI assistant: timetable, courses, announcements, complaints, course matching.

Covers the student context additions, role isolation, the not-enrolled and
ambiguous answer paths, and abbreviation matching. No network access.
"""
import json
from datetime import datetime, time, timezone
from types import SimpleNamespace

import pytest

from app.ai.assistant import SYSTEM_PROMPT
from app.core.security import hash_password
from app.models.announcement import Announcement
from app.models.complaint import Complaint
from app.models.course import Course
from app.models.enrollment import Enrollment
from app.models.faculty import Faculty
from app.models.timetable_slot import TimetableSlot
from app.models.user import User
from app.services.ai_context import (
    build_faculty_context,
    build_hostel_admin_context,
    build_student_context,
)
from app.services.course_matching import direct_answer, match_courses

URL = "/api/v1/ai/ask"
STUDENT_A = "student.a@example.test"


def _course(db, faculty, code, title):
    course = Course(code=code, title=title, faculty_id=faculty.id)
    db.add(course)
    db.flush()
    return course


def _slot(db, course, day, start, end, room):
    db.add(
        TimetableSlot(
            course_id=course.id,
            day_of_week=day,
            start_time=start,
            end_time=end,
            room=room,
        )
    )


@pytest.fixture
def campus(db_session, users):
    """Student A: Data Structures + AI. Student B: Hidden Maths. ML: nobody."""
    db = db_session
    faculty = users["faculty"].faculty_row
    a = users["student_a"].student
    b = users["student_b"].student
    ds = _course(db, faculty, "ZD201", "Data Structures")
    ai = _course(db, faculty, "ZA401", "Artificial Intelligence")
    ml = _course(db, faculty, "ZM501", "Machine Learning")
    hidden = _course(db, faculty, "ZH999", "Hidden Maths")
    db.add_all(
        [
            Enrollment(student_id=a.id, course_id=ds.id),
            Enrollment(student_id=a.id, course_id=ai.id),
            Enrollment(student_id=b.id, course_id=hidden.id),
        ]
    )
    # Created out of weekday order on purpose.
    _slot(db, ds, "Wednesday", time(14, 0), time(15, 30), "Lab 7")
    _slot(db, ds, "Monday", time(9, 0), time(10, 30), "Room 12")
    _slot(db, ai, "Monday", time(0, 5), time(12, 0), "Room 3")
    _slot(db, hidden, "Tuesday", time(8, 0), time(9, 0), "SECRET-ROOM")
    owner = users["faculty"].id
    db.add_all(
        [
            Announcement(
                course_id=ds.id,
                posted_by_user_id=owner,
                title="DS quiz moved",
                body="body",
                created_at=datetime(2026, 3, 2, 10, 0, tzinfo=timezone.utc),
            ),
            Announcement(
                course_id=hidden.id,
                posted_by_user_id=owner,
                title="HIDDEN-ANNOUNCEMENT",
                body="body",
            ),
            Complaint(student_id=a.id, description="Fan is broken", status="open"),
            Complaint(student_id=b.id, description="B-PRIVATE-COMPLAINT", status="open"),
        ]
    )
    db.flush()
    return SimpleNamespace(ds=ds, ai=ai, ml=ml, hidden=hidden)


def _ask(client, auth_headers, email, question):
    return client.post(URL, json={"question": question}, headers=auth_headers(email))


# ---------------------------------------------------------------- student context


def test_timetable_question_sends_timetable_in_context(
    client, auth_headers, fake_gemini, campus
):
    resp = _ask(client, auth_headers, STUDENT_A, "What is my timetable for today?")
    assert resp.status_code == 200
    assert resp.json()["fallback"] is False
    context = json.loads(fake_gemini.calls[0]["context_json"])
    assert context["today"] in {
        "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"
    }
    # Monday..Sunday order, then start time; 12-hour times; room present.
    assert [
        (t["course"], t["day"], t["start"], t["end"], t["room"])
        for t in context["timetable"]
    ] == [
        ("ZA401", "Monday", "12:05 AM", "12:00 PM", "Room 3"),
        ("ZD201", "Monday", "9:00 AM", "10:30 AM", "Room 12"),
        ("ZD201", "Wednesday", "2:00 PM", "3:30 PM", "Lab 7"),
    ]


def test_context_lists_courses_announcements_and_complaints(db_session, users, campus):
    context = build_student_context(db_session, users["student_a"])
    assert [(c["code"], c["title"], c["instructor"]) for c in context["courses"]] == [
        ("ZA401", "Artificial Intelligence", "Dr. Sana Malik"),
        ("ZD201", "Data Structures", "Dr. Sana Malik"),
    ]
    assert {"title": "DS quiz moved", "date": "2026-03-02", "course": "ZD201"} in context[
        "announcements"
    ]
    assert [(c["about"], c["status"]) for c in context["complaints"]] == [
        ("Fan is broken", "open")
    ]


def test_student_context_never_contains_other_students_data(db_session, users, campus):
    text = json.dumps(build_student_context(db_session, users["student_a"]))
    for secret in (
        "Bilal Ahmed",
        "TEST-002",
        "ZH999",
        "Hidden Maths",
        "SECRET-ROOM",
        "HIDDEN-ANNOUNCEMENT",
        "B-PRIVATE-COMPLAINT",
    ):
        assert secret not in text, secret
    assert "student.b@example.test" not in text
    assert "password" not in text.lower()


def test_endpoint_ignores_client_supplied_student_id(
    client, auth_headers, fake_gemini, campus, users
):
    resp = client.post(
        URL,
        json={
            "question": "What is my timetable?",
            "student_id": users["student_b"].student.id,
        },
        headers=auth_headers(STUDENT_A),
    )
    assert resp.status_code == 200
    sent = fake_gemini.calls[0]["context_json"]
    assert "SECRET-ROOM" not in sent and "ZH999" not in sent


def test_context_is_compact(db_session, users, campus):
    compact = json.dumps(
        build_student_context(db_session, users["student_a"]), separators=(",", ":")
    )
    assert len(compact) < 3000


# ------------------------------------------------------- not enrolled / ambiguous


def test_unknown_course_returns_enrolled_courses_without_calling_model(
    client, auth_headers, fake_gemini, campus
):
    resp = _ask(client, auth_headers, STUDENT_A, "What is my attendance in ML?")
    body = resp.json()
    assert resp.status_code == 200
    assert body["fallback"] is False
    assert "not enrolled in Machine Learning" in body["answer"]
    assert "ZD201: Data Structures (Dr. Sana Malik)" in body["answer"]
    assert "ZA401: Artificial Intelligence" in body["answer"]
    assert fake_gemini.calls == []


def test_unknown_course_by_full_title_and_code(client, auth_headers, fake_gemini, campus):
    for question in ("marks in machine learning", "marks in zm 501", "marks in ZM-501"):
        body = _ask(client, auth_headers, STUDENT_A, question).json()
        assert "not enrolled in Machine Learning" in body["answer"], question
    assert fake_gemini.calls == []


def test_enrolled_course_question_goes_to_model_with_matched_code(
    client, auth_headers, fake_gemini, campus
):
    resp = _ask(client, auth_headers, STUDENT_A, "attendance in ds please")
    assert resp.status_code == 200
    context = json.loads(fake_gemini.calls[0]["context_json"])
    assert context["course_match"] == ["ZD201"]


def test_ambiguous_abbreviation_asks_which_course(
    client, auth_headers, fake_gemini, campus, db_session, users
):
    dbs = _course(db_session, users["faculty"].faculty_row, "ZB301", "Database Systems")
    db_session.add(Enrollment(student_id=users["student_a"].student.id, course_id=dbs.id))
    db_session.flush()
    body = _ask(client, auth_headers, STUDENT_A, "My DS attendance?").json()
    assert body["answer"].startswith("Which course do you mean")
    assert "ZB301 Database Systems" in body["answer"]
    assert "ZD201 Data Structures" in body["answer"]
    assert fake_gemini.calls == []


def test_ordinary_words_do_not_trigger_course_answers(
    client, auth_headers, fake_gemini, campus, db_session, users
):
    # "Islamic Studies" has the initials IS, which is also a normal English word.
    _course(db_session, users["faculty"].faculty_row, "ZI101", "Islamic Studies")
    resp = _ask(client, auth_headers, STUDENT_A, "What is my attendance?")
    assert resp.status_code == 200
    assert len(fake_gemini.calls) == 1


# ---------------------------------------------------------------- matching units

CATALOG = [
    SimpleNamespace(code="CS101", title="Programming Fundamentals"),
    SimpleNamespace(code="CS201", title="Data Structures"),
    SimpleNamespace(code="CS301", title="Database Systems"),
    SimpleNamespace(code="CS401", title="Artificial Intelligence"),
    SimpleNamespace(code="CS501", title="Machine Learning"),
]
ENROLLED = [c for c in CATALOG if c.code != "CS501"]


@pytest.mark.parametrize(
    "question",
    [
        "attendance in CS401",
        "attendance in cs 401",
        "attendance in cs-401",
        "attendance in artificial intelligence",
        "ATTENDANCE IN ARTIFICIAL INTELLIGENCE",
        "attendance in AI",
        "attendance in ai?",
    ],
)
def test_matching_finds_course_by_code_title_or_abbreviation(question):
    match = match_courses(question, ENROLLED, CATALOG)
    assert match.kind == "enrolled"
    assert [c.code for c in match.courses] == ["CS401"]


@pytest.mark.parametrize("question", ["marks in PF", "marks in pf", "marks in Pf course"])
def test_matching_initials_are_case_insensitive(question):
    assert [c.code for c in match_courses(question, ENROLLED, CATALOG).courses] == ["CS101"]


def test_matching_ds_is_ambiguous_when_both_ds_courses_enrolled():
    match = match_courses("How is my DS?", ENROLLED, CATALOG)
    assert match.kind == "ambiguous"
    assert [c.code for c in match.courses] == ["CS201", "CS301"]
    assert direct_answer(match, []).startswith("Which course do you mean")


def test_matching_ds_resolves_when_only_one_candidate_enrolled():
    enrolled = [c for c in ENROLLED if c.code != "CS301"]
    match = match_courses("How is my ds?", enrolled, CATALOG)
    assert (match.kind, [c.code for c in match.courses]) == ("enrolled", ["CS201"])


def test_matching_not_enrolled_course():
    match = match_courses("ML marks?", ENROLLED, CATALOG)
    assert match.kind == "not_enrolled"
    assert match.unknown == ("Machine Learning",)


def test_matching_no_course_mentioned():
    assert match_courses("What is my hostel status?", ENROLLED, CATALOG).kind == "none"
    assert direct_answer(match_courses("hello", ENROLLED, CATALOG), []) is None


def test_matching_enrolled_course_wins_over_unknown_one():
    match = match_courses("compare AI and ML", ENROLLED, CATALOG)
    assert (match.kind, [c.code for c in match.courses]) == ("enrolled", ["CS401"])


def test_direct_answer_for_student_without_courses():
    match = match_courses("ML marks", [], CATALOG)
    assert "not enrolled in any courses" in direct_answer(match, [])


# --------------------------------------------------------------- faculty and hostel


def test_faculty_context_has_own_courses_timetable_and_counts(db_session, users, campus):
    context = build_faculty_context(db_session, users["faculty"])
    by_code = {c["code"]: c for c in context["courses"]}
    assert by_code["ZD201"]["enrolled"] == 1
    assert by_code["ZM501"]["enrolled"] == 0
    assert {t["course"] for t in context["timetable"]} >= {"ZD201", "ZA401"}
    wed = [t for t in context["timetable"] if t["day"] == "Wednesday"]
    assert wed == [
        {"course": "ZD201", "day": "Wednesday", "start": "2:00 PM", "end": "3:30 PM", "room": "Lab 7"}
    ]


def test_faculty_context_excludes_other_faculty_courses(db_session, users, campus):
    other = User(
        email="other.faculty@example.test",
        password_hash=hash_password("x"),
        role="faculty",
        full_name="Dr. Other",
    )
    db_session.add(other)
    db_session.flush()
    other_faculty = Faculty(user_id=other.id, department="Physics")
    db_session.add(other_faculty)
    db_session.flush()
    foreign = _course(db_session, other_faculty, "ZP100", "Physics")
    _slot(db_session, foreign, "Friday", time(9, 0), time(10, 0), "FOREIGN-ROOM")
    db_session.flush()
    text = json.dumps(build_faculty_context(db_session, users["faculty"]))
    assert "ZP100" not in text and "FOREIGN-ROOM" not in text


def test_hostel_admin_context_has_occupancy_and_unresolved_complaints(
    db_session, users, campus
):
    context = build_hostel_admin_context(db_session)
    assert set(context["occupancy"]) == {
        "rooms", "beds", "occupied", "available", "unavailable", "occupied_percent"
    }
    assert "applications_by_status" in context
    assert {c["status"] for c in context["unresolved_complaints"]} <= {"open", "in_progress"}
    assert "Fan is broken" in {c["about"] for c in context["unresolved_complaints"]}
    # Academic and timetable data stays out of the hostel admin context.
    text = json.dumps(context)
    for forbidden in ("ZD201", "Data Structures", "Lab 7", "timetable"):
        assert forbidden not in text


# ------------------------------------------------------------------------ prompt


@pytest.mark.parametrize(
    "fragment",
    [
        "code (CS201), full title, or a common abbreviation",
        "not enrolled in it and list the courses",
        "ask which course they mean",
        "day, start to end time and room",
        "Monday to Sunday",
        "12-hour format",
        "name what you can help with instead",
    ],
)
def test_system_prompt_covers_new_behaviour(fragment):
    assert fragment in " ".join(SYSTEM_PROMPT.split())
