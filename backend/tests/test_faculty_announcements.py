"""Example tests for faculty course announcements.

Validates: Requirements 10.2, 10.3, 10.5, 10.6, 10.7, 15.10
"""
import pytest
from sqlalchemy import select

from app.models.announcement import Announcement
from app.models.course import Course
from app.models.enrollment import Enrollment

FACULTY_EMAIL = "faculty.a@example.test"
STUDENT_A = "student.a@example.test"
STUDENT_B = "student.b@example.test"
STUDENT_ANN_URL = "/api/v1/students/me/announcements"


def ann_url(course_id):
    return f"/api/v1/courses/{course_id}/announcements"


@pytest.fixture
def courses(db_session, users):
    fid = users["faculty"].faculty_row.id
    c1 = Course(code="AN1", title="Ann Course 1", faculty_id=fid)
    c2 = Course(code="AN2", title="Ann Course 2", faculty_id=fid)
    db_session.add_all([c1, c2])
    db_session.flush()
    db_session.add_all(
        [
            Enrollment(student_id=users["student_a"].student.id, course_id=c1.id),
            Enrollment(student_id=users["student_b"].student.id, course_id=c2.id),
        ]
    )
    db_session.flush()
    return c1, c2


def _count(db, course):
    return len(
        db.execute(select(Announcement).where(Announcement.course_id == course.id)).scalars().all()
    )


def test_announcement_visible_to_enrolled_student_only(client, users, auth_headers, courses):
    c1, _ = courses
    resp = client.post(
        ann_url(c1.id),
        json={"title": "  Quiz moved  ", "body": "Quiz is on Friday."},
        headers=auth_headers(FACULTY_EMAIL),
    )
    assert resp.status_code == 201, resp.text
    data = resp.json()
    assert data["course_id"] == c1.id
    assert data["title"] == "Quiz moved"
    assert data["posted_by_user_id"] == users["faculty"].id

    enrolled = client.get(STUDENT_ANN_URL, headers=auth_headers(STUDENT_A))
    assert enrolled.status_code == 200
    assert "Quiz moved" in [a["title"] for a in enrolled.json()]

    other = client.get(STUDENT_ANN_URL, headers=auth_headers(STUDENT_B))
    assert other.status_code == 200
    assert "Quiz moved" not in [a["title"] for a in other.json()]


def test_faculty_lists_created_announcement(client, auth_headers, courses):
    c1, _ = courses
    client.post(
        ann_url(c1.id), json={"title": "T", "body": "B"}, headers=auth_headers(FACULTY_EMAIL)
    )
    resp = client.get(ann_url(c1.id), headers=auth_headers(FACULTY_EMAIL))
    assert resp.status_code == 200
    assert [a["title"] for a in resp.json()] == ["T"]


def test_course_id_in_body_returns_422_and_creates_nothing(
    client, db_session, auth_headers, courses
):
    c1, c2 = courses
    resp = client.post(
        ann_url(c1.id),
        json={"title": "T", "body": "B", "course_id": c2.id},
        headers=auth_headers(FACULTY_EMAIL),
    )
    assert resp.status_code == 422
    assert _count(db_session, c1) == 0
    assert _count(db_session, c2) == 0


@pytest.mark.parametrize(
    "title,body",
    [("   ", "B"), ("T", "  "), ("x" * 201, "B"), ("T", "y" * 5001)],
)
def test_invalid_text_returns_422_and_creates_nothing(
    client, db_session, auth_headers, courses, title, body
):
    c1, _ = courses
    resp = client.post(
        ann_url(c1.id), json={"title": title, "body": body}, headers=auth_headers(FACULTY_EMAIL)
    )
    assert resp.status_code == 422
    assert _count(db_session, c1) == 0
