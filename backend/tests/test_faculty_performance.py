"""Example tests for the faculty performance endpoint.

Validates: Requirements 13.2 to 13.10, 15.12
"""
from datetime import date, timedelta

import pytest

from app.core.security import hash_password
from app.models.attendance import Attendance
from app.models.course import Course
from app.models.enrollment import Enrollment
from app.models.mark import Mark
from app.models.student import Student
from app.models.user import User

FACULTY_EMAIL = "faculty.a@example.test"
BASE = date(2024, 1, 1)


def url(course_id):
    return f"/api/v1/courses/{course_id}/performance"


def _student(db, course, n):
    user = User(
        email=f"perf{n}@example.test",
        password_hash=hash_password("Passw0rd!demo"),
        role="student",
        full_name=f"Perf Student {n}",
    )
    db.add(user)
    db.flush()
    s = Student(user_id=user.id, roll_number=f"PF{n:03d}", program="BSSE")
    db.add(s)
    db.flush()
    db.add(Enrollment(student_id=s.id, course_id=course.id))
    db.flush()
    return s


def _attend(db, course, s, statuses):
    for i, st in enumerate(statuses):
        db.add(
            Attendance(
                student_id=s.id,
                course_id=course.id,
                attendance_date=BASE + timedelta(days=i),
                status=st,
            )
        )
    db.flush()


def _mark(db, course, s, score, max_score="100"):
    db.add(
        Mark(
            student_id=s.id,
            course_id=course.id,
            assessment_type="quiz",
            score=score,
            max_score=max_score,
        )
    )
    db.flush()


@pytest.fixture
def course(db_session, users):
    c = Course(code="PF1", title="Perf Course", faculty_id=users["faculty"].faculty_row.id)
    db_session.add(c)
    db_session.flush()
    at_risk = _student(db_session, c, 1)
    needs = _student(db_session, c, 2)
    normal = _student(db_session, c, 3)
    nodata = _student(db_session, c, 4)
    marks_only = _student(db_session, c, 5)
    _attend(db_session, c, at_risk, ["present", "absent"])  # 50%
    _mark(db_session, c, at_risk, "90")
    _attend(db_session, c, needs, ["present"] * 4)  # 100%
    _mark(db_session, c, needs, "55")  # 50 <= 55 < 60
    _attend(db_session, c, normal, ["present"] * 4)
    _mark(db_session, c, normal, "80")
    _mark(db_session, c, marks_only, "40")  # no attendance, low marks
    return c


def test_expected_statuses(client, auth_headers, course):
    resp = client.get(url(course.id), headers=auth_headers(FACULTY_EMAIL))
    assert resp.status_code == 200
    rows = {e["roll_number"]: e for e in resp.json()["students"]}
    assert list(rows) == ["PF001", "PF002", "PF003", "PF004", "PF005"]
    assert rows["PF001"]["status"] == "At Risk"
    assert float(rows["PF001"]["attendance_percentage"]) == 50.0
    assert rows["PF002"]["status"] == "Needs Attention"
    assert rows["PF003"]["status"] == "Normal"
    assert rows["PF004"]["status"] == "Normal"
    assert rows["PF004"]["attendance_percentage"] is None
    assert rows["PF004"]["average_marks_percentage"] is None
    assert rows["PF005"]["status"] == "At Risk"
    assert rows["PF005"]["attendance_percentage"] is None
    assert float(rows["PF005"]["average_marks_percentage"]) == 40.0


@pytest.mark.parametrize(
    "flt,expected",
    [
        ("At Risk", ["PF001", "PF005"]),
        ("Needs Attention", ["PF002"]),
        ("Normal", ["PF003", "PF004"]),
    ],
)
def test_status_filter(client, auth_headers, course, flt, expected):
    resp = client.get(url(course.id), params={"status": flt}, headers=auth_headers(FACULTY_EMAIL))
    assert resp.status_code == 200
    assert [e["roll_number"] for e in resp.json()["students"]] == expected


def test_unknown_status_filter_returns_422(client, auth_headers, course):
    resp = client.get(url(course.id), params={"status": "Unknown"}, headers=auth_headers(FACULTY_EMAIL))
    assert resp.status_code == 422
