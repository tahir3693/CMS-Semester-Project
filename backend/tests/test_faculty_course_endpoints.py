"""Endpoint tests for faculty dashboard, faculty courses and course attendance.

Validates: Requirements 5.1, 5.8-5.10, 6.1, 6.3, 6.4, 7.4-7.6, 8.5-8.9, 18.1-18.5
"""
from datetime import date, timedelta

import pytest
from sqlalchemy import select

from app.core.security import hash_password
from app.models.attendance import Attendance
from app.models.course import Course
from app.models.enrollment import Enrollment
from app.models.faculty import Faculty
from app.models.student import Student
from app.models.user import User
from conftest import TEST_PASSWORD

DASHBOARD = "/api/v1/faculty/me/dashboard"
COURSES = "/api/v1/faculty/me/courses"
DAY = date(2024, 3, 15)
FACULTY_EMAIL = "faculty.a@example.test"


def att_url(course_id):
    return f"/api/v1/courses/{course_id}/attendance"


def _user(db, email, role):
    user = User(
        email=email, password_hash=hash_password(TEST_PASSWORD), role=role, full_name="Extra User"
    )
    db.add(user)
    db.flush()
    return user


def _headers_for(role, db, auth_headers):
    if role == "system_admin":
        _user(db, "sysadmin@example.test", "system_admin")
        return auth_headers("sysadmin@example.test")
    emails = {
        "student": "student.a@example.test",
        "hostel_admin": "hostel.admin@example.test",
    }
    return auth_headers(emails[role])


@pytest.fixture
def course(db_session, users):
    c = Course(code="FC1", title="Faculty Course 1", faculty_id=users["faculty"].faculty_row.id)
    db_session.add(c)
    db_session.flush()
    db_session.add_all(
        [
            Enrollment(student_id=users["student_a"].student.id, course_id=c.id),
            Enrollment(student_id=users["student_b"].student.id, course_id=c.id),
        ]
    )
    db_session.flush()
    return c


@pytest.fixture
def foreign_course(db_session, users):
    other = _user(db_session, "other.faculty@example.test", "faculty")
    fac = Faculty(user_id=other.id, department="Mathematics")
    db_session.add(fac)
    db_session.flush()
    c = Course(code="FC2", title="Foreign Course", faculty_id=fac.id)
    db_session.add(c)
    db_session.flush()
    db_session.add(Enrollment(student_id=users["student_a"].student.id, course_id=c.id))
    db_session.flush()
    return c


def _rows(db, course_id):
    return db.execute(
        select(Attendance.student_id, Attendance.attendance_date, Attendance.status).where(
            Attendance.course_id == course_id
        )
    ).all()


def _body(users, status="present", d=DAY):
    return {
        "attendance_date": d.isoformat(),
        "records": [{"student_id": users["student_a"].student.id, "status": status}],
    }


# --- success ---------------------------------------------------------------------------
def test_dashboard_success(client, users, course, auth_headers):
    resp = client.get(DASHBOARD, headers=auth_headers(FACULTY_EMAIL))
    assert resp.status_code == 200
    body = resp.json()
    assert set(body) >= {"assigned_courses", "total_enrolled_students", "recent_attendance"}
    assert [c["code"] for c in body["assigned_courses"]] == ["FC1"]
    assert body["assigned_courses"][0]["enrolled_students_count"] == 2
    assert body["total_enrolled_students"] == 2


def test_courses_success_only_own(client, users, course, foreign_course, auth_headers):
    resp = client.get(COURSES, headers=auth_headers(FACULTY_EMAIL))
    assert resp.status_code == 200
    assert resp.json() == [{"id": course.id, "code": "FC1", "title": "Faculty Course 1"}]


def test_get_attendance_success(client, users, course, auth_headers):
    resp = client.get(
        att_url(course.id), params={"date": DAY.isoformat()}, headers=auth_headers(FACULTY_EMAIL)
    )
    assert resp.status_code == 200
    body = resp.json()
    assert body["course_id"] == course.id
    assert [e["roll_number"] for e in body["students"]] == ["TEST-001", "TEST-002"]
    assert all(e["status"] is None for e in body["students"])


def test_post_attendance_success(client, db_session, users, course, auth_headers):
    resp = client.post(
        att_url(course.id), json=_body(users), headers=auth_headers(FACULTY_EMAIL)
    )
    assert resp.status_code == 200
    body = resp.json()
    assert (body["created_count"], body["updated_count"]) == (1, 0)
    assert len(_rows(db_session, course.id)) == 1


# --- 401 / 403 ---------------------------------------------------------------------------
def test_no_token_returns_401(client, users, course):
    assert client.get(DASHBOARD).status_code == 401
    assert client.get(COURSES).status_code == 401
    assert client.get(att_url(course.id), params={"date": DAY.isoformat()}).status_code == 401
    assert client.post(att_url(course.id), json=_body(users)).status_code == 401


@pytest.mark.parametrize("role", ["student", "hostel_admin", "system_admin"])
def test_other_roles_return_403(client, db_session, users, course, auth_headers, role):
    h = _headers_for(role, db_session, auth_headers)
    assert client.get(DASHBOARD, headers=h).status_code == 403
    assert client.get(COURSES, headers=h).status_code == 403
    assert (
        client.get(att_url(course.id), params={"date": DAY.isoformat()}, headers=h).status_code
        == 403
    )
    assert client.post(att_url(course.id), json=_body(users), headers=h).status_code == 403
    assert _rows(db_session, course.id) == []


# --- ownership ---------------------------------------------------------------------------
def test_other_faculty_course_403_and_nothing_stored(
    client, db_session, users, foreign_course, auth_headers
):
    h = auth_headers(FACULTY_EMAIL)
    assert (
        client.get(att_url(foreign_course.id), params={"date": DAY.isoformat()}, headers=h).status_code
        == 403
    )
    assert client.post(att_url(foreign_course.id), json=_body(users), headers=h).status_code == 403
    assert _rows(db_session, foreign_course.id) == []


# --- upsert --------------------------------------------------------------------------------
def test_saving_twice_keeps_one_record_with_second_status(
    client, db_session, users, course, auth_headers
):
    h = auth_headers(FACULTY_EMAIL)
    assert client.post(att_url(course.id), json=_body(users, "present"), headers=h).status_code == 200
    r2 = client.post(att_url(course.id), json=_body(users, "absent"), headers=h)
    assert r2.status_code == 200
    assert (r2.json()["created_count"], r2.json()["updated_count"]) == (0, 1)
    rows = _rows(db_session, course.id)
    assert len(rows) == 1 and rows[0].status == "absent"


# --- 404 / 422 -----------------------------------------------------------------------------
def test_unknown_course_returns_404(client, users, auth_headers):
    h = auth_headers(FACULTY_EMAIL)
    assert client.get(att_url(999999), params={"date": DAY.isoformat()}, headers=h).status_code == 404
    assert client.post(att_url(999999), json=_body(users), headers=h).status_code == 404


@pytest.mark.parametrize("params", [{}, {"date": "not-a-date"}, {"date": "2024-13-45"}])
def test_get_missing_or_invalid_date_returns_422(client, users, course, auth_headers, params):
    resp = client.get(att_url(course.id), params=params, headers=auth_headers(FACULTY_EMAIL))
    assert resp.status_code == 422


def _post_invalid(client, db_session, course, auth_headers, body):
    resp = client.post(att_url(course.id), json=body, headers=auth_headers(FACULTY_EMAIL))
    assert resp.status_code == 422, resp.text
    assert _rows(db_session, course.id) == []


def test_post_missing_date_422(client, db_session, users, course, auth_headers):
    body = _body(users)
    del body["attendance_date"]
    _post_invalid(client, db_session, course, auth_headers, body)


def test_post_invalid_date_422(client, db_session, users, course, auth_headers):
    body = _body(users)
    body["attendance_date"] = "yesterday"
    _post_invalid(client, db_session, course, auth_headers, body)


def test_post_empty_records_422(client, db_session, users, course, auth_headers):
    body = _body(users)
    body["records"] = []
    _post_invalid(client, db_session, course, auth_headers, body)


def test_post_future_date_422(client, db_session, users, course, auth_headers):
    _post_invalid(
        client, db_session, course, auth_headers, _body(users, d=date.today() + timedelta(days=1))
    )


def test_post_bad_status_422(client, db_session, users, course, auth_headers):
    _post_invalid(client, db_session, course, auth_headers, _body(users, status="late"))
