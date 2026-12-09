"""Endpoint tests for GET /students/me/dashboard and /students/me/attendance.

Validates: Requirements 3.1, 3.6-3.9, 3.11-3.13, 4.1, 4.4, 4.7, 4.8, 18.1, 18.2, 18.3, 18.6
"""
from datetime import date, datetime, timedelta, timezone

import pytest

from app.core.security import hash_password
from app.models.announcement import Announcement
from app.models.attendance import Attendance
from app.models.course import Course
from app.models.enrollment import Enrollment
from app.models.mark import Mark
from app.models.user import User
from conftest import TEST_PASSWORD

DASHBOARD = "/api/v1/students/me/dashboard"
ATTENDANCE = "/api/v1/students/me/attendance"
BOTH = [DASHBOARD, ATTENDANCE]
BASE = datetime(2025, 1, 1, tzinfo=timezone.utc)


def _make_user(db, email, role):
    user = User(
        email=email, password_hash=hash_password(TEST_PASSWORD), role=role, full_name="Extra User"
    )
    db.add(user)
    db.flush()
    return user


@pytest.fixture
def courses(db_session, users):
    fid = users["faculty"].faculty_row.id
    c = [Course(code=f"TST{i}", title=f"Test Course {i}", faculty_id=fid) for i in (1, 2, 3)]
    db_session.add_all(c)
    db_session.flush()
    return c  # c[0], c[1] enrolled for student_a; c[2] not enrolled


@pytest.fixture
def enrolled(db_session, users, courses):
    sid = users["student_a"].student.id
    db_session.add_all([Enrollment(student_id=sid, course_id=courses[i].id) for i in (0, 1)])
    db_session.flush()


# --- authentication / authorization -------------------------------------------------
@pytest.mark.parametrize("url", BOTH)
def test_success_with_student_token(client, users, auth_headers, url):
    resp = client.get(url, headers=auth_headers("student.a@example.test"))
    assert resp.status_code == 200
    body = resp.json()
    if url == DASHBOARD:
        assert set(body) >= {
            "profile",
            "enrolled_courses_count",
            "overall_attendance_percentage",
            "latest_results",
            "latest_announcements",
            "hostel_application",
        }
        assert body["profile"]["roll_number"] == "TEST-001"
        assert body["hostel_application"] is None
    else:
        assert set(body) >= {"overall_attendance_percentage", "courses"}


@pytest.mark.parametrize("url", BOTH)
def test_no_token_returns_401(client, users, url):
    assert client.get(url).status_code == 401


@pytest.mark.parametrize("url", BOTH)
@pytest.mark.parametrize("role", ["faculty", "hostel_admin", "system_admin"])
def test_other_roles_return_403(client, db_session, users, auth_headers, url, role):
    if role == "system_admin":
        _make_user(db_session, "sysadmin@example.test", "system_admin")
        email = "sysadmin@example.test"
    else:
        email = {"faculty": "faculty.a@example.test", "hostel_admin": "hostel.admin@example.test"}[
            role
        ]
    assert client.get(url, headers=auth_headers(email)).status_code == 403


@pytest.mark.parametrize("url", BOTH)
def test_student_user_without_students_row_returns_404(
    client, db_session, users, auth_headers, url
):
    _make_user(db_session, "orphan.student@example.test", "student")
    resp = client.get(url, headers=auth_headers("orphan.student@example.test"))
    assert resp.status_code == 404


# --- dashboard rules (Requirement 3 criteria 6-9) ------------------------------------
def _mark(db, sid, cid, i, published, at, assessment_type="quiz"):
    m = Mark(
        student_id=sid,
        course_id=cid,
        assessment_type=assessment_type,
        score=i,
        max_score=10,
        is_published=published,
        published_at=at,
    )
    db.add(m)
    return m


def test_latest_results_published_only_limit_and_ordering(
    client, db_session, users, courses, enrolled, auth_headers
):
    sid = users["student_a"].student.id
    c1, c2 = courses[0].id, courses[1].id
    # (student, course, assessment_type) is unique, so marks are spread over both
    # enrolled courses. Score i identifies each mark.
    # Five published with distinct times, one unpublished with the newest time.
    for i, cid, kind in [
        (1, c1, "quiz"), (2, c1, "assignment"), (3, c1, "midterm"),
        (4, c2, "quiz"), (5, c2, "assignment"),
    ]:
        _mark(db_session, sid, cid, i, True, BASE + timedelta(days=i), kind)
    _mark(db_session, sid, c2, 9, False, BASE + timedelta(days=30), "midterm")
    # Another student's published mark must not appear.
    _mark(db_session, users["student_b"].student.id, c1, 8, True, BASE + timedelta(days=40))
    # Tie on published_at: greater id first.
    tie_a = _mark(db_session, sid, c2, 6, True, BASE + timedelta(days=50), "final")
    tie_b = _mark(db_session, sid, c1, 7, True, BASE + timedelta(days=50), "final")
    db_session.flush()
    assert tie_b.id > tie_a.id

    results = client.get(DASHBOARD, headers=auth_headers("student.a@example.test")).json()[
        "latest_results"
    ]
    assert [(r["course_code"], r["assessment_type"], float(r["score"])) for r in results] == [
        ("TST1", "final", 7.0),
        ("TST2", "final", 6.0),
        ("TST2", "assignment", 5.0),
    ]
    assert results[0]["course_title"] == "Test Course 1"
    assert {"score", "max_score"} <= set(results[0])


def test_unpublished_marks_excluded(client, db_session, users, courses, enrolled, auth_headers):
    _mark(db_session, users["student_a"].student.id, courses[0].id, 1, False, None)
    db_session.flush()
    body = client.get(DASHBOARD, headers=auth_headers("student.a@example.test")).json()
    assert body["latest_results"] == []


def test_latest_announcements_scope_limit_and_ordering(
    client, db_session, users, courses, enrolled, auth_headers
):
    poster = users["faculty"].id

    def ann(title, course, days):
        a = Announcement(
            course_id=course.id if course else None,
            posted_by_user_id=poster,
            title=title,
            body="body",
            created_at=BASE + timedelta(days=days),
        )
        db_session.add(a)
        return a

    ann("old-enrolled", courses[0], 1)
    ann("global", None, 2)
    ann("other-course-newest", courses[2], 10)  # not enrolled: excluded
    ann("enrolled-2", courses[1], 3)
    tie_a = ann("tie-a", courses[0], 4)
    tie_b = ann("tie-b", None, 4)
    db_session.flush()
    assert tie_b.id > tie_a.id

    items = client.get(DASHBOARD, headers=auth_headers("student.a@example.test")).json()[
        "latest_announcements"
    ]
    assert [a["title"] for a in items] == ["tie-b", "tie-a", "enrolled-2"]
    assert items[0]["course_code"] is None
    assert items[1]["course_code"] == "TST1"
    assert {"title", "body", "created_at", "course_code"} <= set(items[0])


def test_announcements_without_enrollments_only_global(
    client, db_session, users, courses, auth_headers
):
    poster = users["faculty"].id
    db_session.add_all(
        [
            Announcement(course_id=courses[0].id, posted_by_user_id=poster, title="c", body="b"),
            Announcement(course_id=None, posted_by_user_id=poster, title="g", body="b"),
        ]
    )
    db_session.flush()
    items = client.get(DASHBOARD, headers=auth_headers("student.a@example.test")).json()[
        "latest_announcements"
    ]
    assert [a["title"] for a in items] == ["g"]


# --- attendance endpoint --------------------------------------------------------------
def test_attendance_per_course_counts_including_empty_course(
    client, db_session, users, courses, enrolled, auth_headers
):
    sid = users["student_a"].student.id
    other = users["student_b"].student.id
    day = date(2025, 2, 1)
    statuses = ["present", "present", "absent", "leave"]
    for i, st in enumerate(statuses):
        db_session.add(
            Attendance(
                student_id=sid,
                course_id=courses[0].id,
                attendance_date=day + timedelta(days=i),
                status=st,
            )
        )
    # Records that must be excluded: other student, and non-enrolled course.
    db_session.add(
        Attendance(student_id=other, course_id=courses[0].id, attendance_date=day, status="absent")
    )
    db_session.add(
        Attendance(student_id=sid, course_id=courses[2].id, attendance_date=day, status="absent")
    )
    db_session.flush()

    body = client.get(ATTENDANCE, headers=auth_headers("student.a@example.test")).json()
    by_code = {c["course_code"]: c for c in body["courses"]}
    assert set(by_code) == {"TST1", "TST2"}

    c1 = by_code["TST1"]
    assert (c1["present_count"], c1["absent_count"], c1["leave_count"]) == (2, 1, 1)
    assert c1["total_classes"] == 4
    assert c1["attendance_percentage"] == "50.00"
    assert c1["course_id"] == courses[0].id

    c2 = by_code["TST2"]
    assert (c2["present_count"], c2["absent_count"], c2["leave_count"]) == (0, 0, 0)
    assert c2["total_classes"] == 0
    assert c2["attendance_percentage"] == "0.00"

    assert body["overall_attendance_percentage"] == "50.00"

    dash = client.get(DASHBOARD, headers=auth_headers("student.a@example.test")).json()
    assert dash["enrolled_courses_count"] == 2
    assert dash["overall_attendance_percentage"] == "50.00"
