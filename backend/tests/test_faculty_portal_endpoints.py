"""Access-control and response-shape tests for every faculty-portal endpoint.

Validates: Requirements 1.3, 1.4, 1.5, 1.6, 1.7, 1.8, 15.1, 15.2, 15.3, 15.4
"""
from datetime import date, time

import pytest
from sqlalchemy import func, select

from app.core.security import hash_password
from app.models.announcement import Announcement
from app.models.attendance import Attendance
from app.models.course import Course
from app.models.enrollment import Enrollment
from app.models.faculty import Faculty
from app.models.mark import Mark
from app.models.timetable_slot import TimetableSlot
from app.models.user import User
from conftest import TEST_PASSWORD

OWNER = "faculty.a@example.test"
OTHER = "faculty.other@example.test"
NO_ROW = "faculty.norow@example.test"
STUDENT = "student.a@example.test"
HOSTEL = "hostel.admin@example.test"
UNKNOWN_COURSE_ID = 999_999_999


# ---------------------------------------------------------------- expected response shapes
STUDENTS_KEYS = {"student_id", "roll_number", "full_name", "email", "program", "semester"}
SUMMARY_KEYS = {"course_id", "total_classes_held", "students"}
SUMMARY_STUDENT_KEYS = {
    "student_id", "roll_number", "full_name", "present_count", "absent_count",
    "leave_count", "total_classes", "attendance_percentage",
}
DATES_KEYS = {"attendance_date", "present_count", "absent_count", "leave_count"}
PERF_KEYS = {"course_id", "students"}
PERF_STUDENT_KEYS = {
    "student_id", "roll_number", "full_name", "attendance_percentage",
    "average_marks_percentage", "status",
}
MARKS_KEYS = {"course_id", "students"}
MARKS_STUDENT_KEYS = {
    "student_id", "roll_number", "full_name", "marks", "total_score",
    "total_max_score", "percentage", "grade",
}
MARK_KEYS = {"assessment_type", "score", "max_score", "is_published", "published_at"}
UPSERT_KEYS = {"course_id", "assessment_type", "created_count", "updated_count", "records"}
UPSERT_RECORD_KEYS = {"student_id", "score", "max_score", "is_published"}
PUBLISH_KEYS = {"course_id", "published_count"}
ANNOUNCEMENT_KEYS = {"id", "course_id", "title", "body", "created_at", "posted_by_user_id"}
SLOT_KEYS = {
    "slot_id", "course_id", "course_code", "course_title", "day_of_week",
    "start_time", "end_time", "room",
}


def _keys(obj, expected):
    assert set(obj) == expected


def _list_of(expected):
    def check(body):
        assert isinstance(body, list) and body
        for item in body:
            _keys(item, expected)

    return check


def _check_students(body):
    _list_of(STUDENTS_KEYS)(body)


def _check_summary(body):
    _keys(body, SUMMARY_KEYS)
    assert body["students"]
    for s in body["students"]:
        _keys(s, SUMMARY_STUDENT_KEYS)


def _check_performance(body):
    _keys(body, PERF_KEYS)
    assert body["students"]
    for s in body["students"]:
        _keys(s, PERF_STUDENT_KEYS)


def _check_marks(body):
    _keys(body, MARKS_KEYS)
    assert body["students"]
    for s in body["students"]:
        _keys(s, MARKS_STUDENT_KEYS)
        assert s["marks"]
        for m in s["marks"]:
            _keys(m, MARK_KEYS)


def _check_upsert(body):
    _keys(body, UPSERT_KEYS)
    assert body["records"]
    for r in body["records"]:
        _keys(r, UPSERT_RECORD_KEYS)


def _check_publish(body):
    _keys(body, PUBLISH_KEYS)


def _check_announcement_created(body):
    _keys(body, ANNOUNCEMENT_KEYS)


# (id, method, path template, body builder or None, success status, success checker)
# Path templates use {cid}; body builders take the enrolled student id.
ENDPOINTS = [
    ("class-list", "GET", "/api/v1/courses/{cid}/students", None, 200, _check_students),
    ("attendance-summary", "GET", "/api/v1/courses/{cid}/attendance/summary", None, 200,
     _check_summary),
    ("attendance-dates", "GET", "/api/v1/courses/{cid}/attendance/dates", None, 200,
     _list_of(DATES_KEYS)),
    ("performance", "GET", "/api/v1/courses/{cid}/performance", None, 200, _check_performance),
    ("marks-list", "GET", "/api/v1/courses/{cid}/marks", None, 200, _check_marks),
    ("marks-save", "POST", "/api/v1/courses/{cid}/marks",
     lambda sid: {
         "assessment_type": "assignment",
         "max_score": "20",
         "records": [{"student_id": sid, "score": "15"}],
     }, 200, _check_upsert),
    ("marks-publish", "PATCH", "/api/v1/courses/{cid}/marks/publish",
     lambda sid: {}, 200, _check_publish),
    ("announcements-list", "GET", "/api/v1/courses/{cid}/announcements", None, 200,
     _list_of(ANNOUNCEMENT_KEYS)),
    ("announcements-create", "POST", "/api/v1/courses/{cid}/announcements",
     lambda sid: {"title": "Notice", "body": "Class moved."}, 201,
     _check_announcement_created),
]
COURSE_IDS = [e[0] for e in ENDPOINTS]
TIMETABLE_URL = "/api/v1/faculty/me/timetable"


# ---------------------------------------------------------------- fixtures
def _make_faculty_user(db, email, with_row=True):
    user = User(
        email=email,
        password_hash=hash_password(TEST_PASSWORD),
        role="faculty",
        full_name=f"Faculty {email}",
    )
    db.add(user)
    db.flush()
    if with_row:
        db.add(Faculty(user_id=user.id, department="Mathematics"))
        db.flush()
    return user


@pytest.fixture
def world(db_session, users):
    """Owner's course with one enrolled student, a mark, attendance, announcement and slot."""
    db = db_session
    _make_faculty_user(db, OTHER)
    _make_faculty_user(db, NO_ROW, with_row=False)

    course = Course(code="AC1", title="Access Course", faculty_id=users["faculty"].faculty_row.id)
    db.add(course)
    db.flush()
    student = users["student_a"].student
    db.add(Enrollment(student_id=student.id, course_id=course.id))
    db.add(
        Attendance(
            student_id=student.id, course_id=course.id,
            attendance_date=date(2024, 1, 10), status="present",
        )
    )
    db.add(
        Mark(
            student_id=student.id, course_id=course.id, assessment_type="quiz",
            score=8, max_score=10,
        )
    )
    db.add(
        Announcement(
            course_id=course.id, posted_by_user_id=users["faculty"].id,
            title="Welcome", body="Hello",
        )
    )
    db.add(
        TimetableSlot(
            course_id=course.id, day_of_week="Monday",
            start_time=time(9, 0), end_time=time(10, 0),
        )
    )
    db.flush()
    return {"course_id": course.id, "student_id": student.id}


def _snapshot(db):
    db.expire_all()
    return {
        "marks": sorted(
            (m.id, m.score, m.max_score, m.is_published, m.published_at)
            for m in db.scalars(select(Mark))
        ),
        "attendance": db.scalar(select(func.count()).select_from(Attendance)),
        "announcements": db.scalar(select(func.count()).select_from(Announcement)),
    }


def _call(client, method, url, headers, body):
    kwargs = {"headers": headers}
    if body is not None:
        kwargs["json"] = body
    return client.request(method, url, **kwargs)


def _setup(world, path, builder):
    url = path.format(cid=world["course_id"])
    body = builder(world["student_id"]) if builder else None
    return url, body


# ---------------------------------------------------------------- course-scoped endpoints
@pytest.mark.parametrize("name,method,path,builder,ok,check", ENDPOINTS, ids=COURSE_IDS)
def test_owner_succeeds_with_exact_keys_and_no_password_hash(
    client, world, auth_headers, name, method, path, builder, ok, check
):
    url, body = _setup(world, path, builder)
    resp = _call(client, method, url, auth_headers(OWNER), body)
    assert resp.status_code == ok, resp.text
    check(resp.json())
    assert "password_hash" not in resp.text


@pytest.mark.parametrize("name,method,path,builder,ok,check", ENDPOINTS, ids=COURSE_IDS)
def test_missing_or_invalid_token_returns_401(
    client, world, name, method, path, builder, ok, check
):
    url, body = _setup(world, path, builder)
    assert _call(client, method, url, {}, body).status_code == 401
    bad = {"Authorization": "Bearer not.a.token"}
    assert _call(client, method, url, bad, body).status_code == 401


@pytest.mark.parametrize("email", [STUDENT, HOSTEL], ids=["student", "hostel_admin"])
@pytest.mark.parametrize("name,method,path,builder,ok,check", ENDPOINTS, ids=COURSE_IDS)
def test_non_faculty_roles_get_403_and_change_nothing(
    client, db_session, world, auth_headers, email, name, method, path, builder, ok, check
):
    url, body = _setup(world, path, builder)
    before = _snapshot(db_session)
    resp = _call(client, method, url, auth_headers(email), body)
    assert resp.status_code == 403
    assert _snapshot(db_session) == before


@pytest.mark.parametrize("name,method,path,builder,ok,check", ENDPOINTS, ids=COURSE_IDS)
def test_other_faculty_gets_403_and_nothing_is_created_changed_or_published(
    client, db_session, world, auth_headers, name, method, path, builder, ok, check
):
    url, body = _setup(world, path, builder)
    before = _snapshot(db_session)
    resp = _call(client, method, url, auth_headers(OTHER), body)
    assert resp.status_code == 403
    assert "password_hash" not in resp.text
    assert _snapshot(db_session) == before


@pytest.mark.parametrize("name,method,path,builder,ok,check", ENDPOINTS, ids=COURSE_IDS)
def test_unknown_course_returns_404(
    client, world, auth_headers, name, method, path, builder, ok, check
):
    url = path.format(cid=UNKNOWN_COURSE_ID)
    body = builder(world["student_id"]) if builder else None
    assert _call(client, method, url, auth_headers(OWNER), body).status_code == 404


@pytest.mark.parametrize("name,method,path,builder,ok,check", ENDPOINTS, ids=COURSE_IDS)
def test_faculty_without_faculty_row_returns_404(
    client, db_session, world, auth_headers, name, method, path, builder, ok, check
):
    url, body = _setup(world, path, builder)
    before = _snapshot(db_session)
    assert _call(client, method, url, auth_headers(NO_ROW), body).status_code == 404
    assert _snapshot(db_session) == before


# ---------------------------------------------------------------- GET /faculty/me/timetable
def test_timetable_owner_gets_exact_keys(client, world, auth_headers):
    resp = client.get(TIMETABLE_URL, headers=auth_headers(OWNER))
    assert resp.status_code == 200, resp.text
    _list_of(SLOT_KEYS)(resp.json())
    assert "password_hash" not in resp.text


def test_timetable_requires_token(client, world):
    assert client.get(TIMETABLE_URL).status_code == 401
    bad = {"Authorization": "Bearer not.a.token"}
    assert client.get(TIMETABLE_URL, headers=bad).status_code == 401


@pytest.mark.parametrize("email", [STUDENT, HOSTEL], ids=["student", "hostel_admin"])
def test_timetable_rejects_non_faculty_roles(client, world, auth_headers, email):
    assert client.get(TIMETABLE_URL, headers=auth_headers(email)).status_code == 403


def test_timetable_faculty_without_row_returns_404(client, world, auth_headers):
    assert client.get(TIMETABLE_URL, headers=auth_headers(NO_ROW)).status_code == 404


def test_timetable_other_faculty_does_not_see_owner_slots(client, world, auth_headers):
    resp = client.get(TIMETABLE_URL, headers=auth_headers(OTHER))
    assert resp.status_code == 200
    assert resp.json() == []
