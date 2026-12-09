"""Example tests for the class list and attendance correction endpoints.

Validates: Requirements 3.3, 3.4, 3.5, 6.3, 15.13
"""
from datetime import date, timedelta

import pytest
from sqlalchemy import select

from app.models.attendance import Attendance
from app.models.course import Course
from app.models.enrollment import Enrollment
from app.models.student import Student
from app.models.user import User

FACULTY_EMAIL = "faculty.a@example.test"
DAY1 = date(2024, 3, 14)
DAY2 = date(2024, 3, 15)


def students_url(course_id):
    return f"/api/v1/courses/{course_id}/students"


def att_url(course_id):
    return f"/api/v1/courses/{course_id}/attendance"


def summary_url(course_id):
    return f"/api/v1/courses/{course_id}/attendance/summary"


def _course(db, users, code):
    c = Course(code=code, title=f"Course {code}", faculty_id=users["faculty"].faculty_row.id)
    db.add(c)
    db.flush()
    return c


def _student(db, n, roll):
    user = User(
        email=f"cls.student.{n}@example.test",
        password_hash="not-a-real-hash",
        role="student",
        full_name=f"Class Student {n}",
    )
    db.add(user)
    db.flush()
    s = Student(user_id=user.id, roll_number=roll, program="BSSE")
    db.add(s)
    db.flush()
    return s


def _enroll(db, student, course):
    db.add(Enrollment(student_id=student.id, course_id=course.id))
    db.flush()


def _post(client, headers, course, student_id, status, d):
    return client.post(
        att_url(course.id),
        json={
            "attendance_date": d.isoformat(),
            "records": [{"student_id": student_id, "status": status}],
        },
        headers=headers,
    )


def _percentage(client, headers, course, student_id):
    body = client.get(summary_url(course.id), headers=headers).json()
    return float(
        next(s for s in body["students"] if s["student_id"] == student_id)["attendance_percentage"]
    )


# --- class list (3.3, 3.4, 3.5) -------------------------------------------------------------
def test_class_list_ordered_by_roll_number(client, db_session, users, auth_headers):
    course = _course(db_session, users, "CL1")
    # Enroll in non-sorted order; fixture rolls are TEST-001 / TEST-002.
    z = _student(db_session, 1, "ZZ-900")
    a = _student(db_session, 2, "AA-100")
    for s in (z, users["student_b"].student, a, users["student_a"].student):
        _enroll(db_session, s, course)

    resp = client.get(students_url(course.id), headers=auth_headers(FACULTY_EMAIL))
    assert resp.status_code == 200
    rolls = [e["roll_number"] for e in resp.json()]
    assert rolls == ["AA-100", "TEST-001", "TEST-002", "ZZ-900"]
    assert set(resp.json()[0]) >= {"student_id", "roll_number", "full_name", "email", "program"}


def test_class_list_excludes_non_enrolled_students(client, db_session, users, auth_headers):
    course = _course(db_session, users, "CL2")
    other = _course(db_session, users, "CL3")
    _enroll(db_session, users["student_a"].student, course)
    _enroll(db_session, users["student_b"].student, other)  # enrolled elsewhere only

    resp = client.get(students_url(course.id), headers=auth_headers(FACULTY_EMAIL))
    assert resp.status_code == 200
    assert [e["roll_number"] for e in resp.json()] == ["TEST-001"]


def test_class_list_empty_course_returns_empty_list(client, db_session, users, auth_headers):
    course = _course(db_session, users, "CL4")
    resp = client.get(students_url(course.id), headers=auth_headers(FACULTY_EMAIL))
    assert resp.status_code == 200
    assert resp.json() == []


# --- attendance correction (6.3, 15.13) --------------------------------------------------------
def test_correcting_past_date_updates_record_without_new_row_and_changes_percentage(
    client, db_session, users, auth_headers
):
    course = _course(db_session, users, "AC1")
    sid = users["student_a"].student.id
    _enroll(db_session, users["student_a"].student, course)
    h = auth_headers(FACULTY_EMAIL)

    assert _post(client, h, course, sid, "present", DAY1).status_code == 200
    assert _post(client, h, course, sid, "present", DAY2).status_code == 200
    assert _percentage(client, h, course, sid) == 100.0

    resp = _post(client, h, course, sid, "absent", DAY2)
    assert resp.status_code == 200
    assert (resp.json()["created_count"], resp.json()["updated_count"]) == (0, 1)

    rows = db_session.execute(
        select(Attendance.attendance_date, Attendance.status).where(
            Attendance.course_id == course.id, Attendance.student_id == sid
        )
    ).all()
    assert len(rows) == 2
    assert {r.attendance_date: r.status for r in rows} == {DAY1: "present", DAY2: "absent"}
    assert _percentage(client, h, course, sid) == 50.0


def test_correction_with_future_date_returns_422_and_stores_nothing(
    client, db_session, users, auth_headers
):
    course = _course(db_session, users, "AC2")
    sid = users["student_a"].student.id
    _enroll(db_session, users["student_a"].student, course)

    resp = _post(
        client, auth_headers(FACULTY_EMAIL), course, sid, "present", date.today() + timedelta(days=1)
    )
    assert resp.status_code == 422
    count = db_session.execute(
        select(Attendance.id).where(Attendance.course_id == course.id)
    ).all()
    assert count == []
