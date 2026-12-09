"""Example tests for the faculty marks endpoints.

Validates: Requirements 9.6, 15.5, 15.6, 15.7
"""
import pytest
from sqlalchemy import select

from app.models.course import Course
from app.models.enrollment import Enrollment
from app.models.mark import Mark

FACULTY_EMAIL = "faculty.a@example.test"
STUDENT_A = "student.a@example.test"
STUDENT_B = "student.b@example.test"


def marks_url(course_id):
    return f"/api/v1/courses/{course_id}/marks"


def publish_url(course_id):
    return f"/api/v1/courses/{course_id}/marks/publish"


@pytest.fixture
def course(db_session, users):
    c = Course(code="MK1", title="Marks Course", faculty_id=users["faculty"].faculty_row.id)
    db_session.add(c)
    db_session.flush()
    db_session.add(Enrollment(student_id=users["student_a"].student.id, course_id=c.id))
    db_session.flush()
    return c


def _body(sid, score="8", max_score="10", atype="quiz"):
    return {
        "assessment_type": atype,
        "max_score": max_score,
        "records": [{"student_id": sid, "score": score}],
    }


def _mark_rows(db, course):
    return db.execute(select(Mark).where(Mark.course_id == course.id)).scalars().all()


# --- validation failures store nothing (15.5, 15.6) ---------------------------------------------
def test_score_above_max_returns_422_and_stores_nothing(
    client, db_session, users, auth_headers, course
):
    sid = users["student_a"].student.id
    resp = client.post(
        marks_url(course.id), json=_body(sid, score="11"), headers=auth_headers(FACULTY_EMAIL)
    )
    assert resp.status_code == 422
    assert _mark_rows(db_session, course) == []


def test_negative_score_returns_422_and_stores_nothing(
    client, db_session, users, auth_headers, course
):
    sid = users["student_a"].student.id
    resp = client.post(
        marks_url(course.id), json=_body(sid, score="-1"), headers=auth_headers(FACULTY_EMAIL)
    )
    assert resp.status_code == 422
    assert _mark_rows(db_session, course) == []


def test_max_score_zero_returns_422_and_stores_nothing(
    client, db_session, users, auth_headers, course
):
    sid = users["student_a"].student.id
    resp = client.post(
        marks_url(course.id),
        json=_body(sid, score="0", max_score="0"),
        headers=auth_headers(FACULTY_EMAIL),
    )
    assert resp.status_code == 422
    assert _mark_rows(db_session, course) == []


def test_unknown_assessment_type_returns_422_and_stores_nothing(
    client, db_session, users, auth_headers, course
):
    sid = users["student_a"].student.id
    resp = client.post(
        marks_url(course.id),
        json=_body(sid, atype="homework"),
        headers=auth_headers(FACULTY_EMAIL),
    )
    assert resp.status_code == 422
    assert _mark_rows(db_session, course) == []


def test_non_enrolled_student_returns_422_and_stores_nothing(
    client, db_session, users, auth_headers, course
):
    outsider = users["student_b"].student.id  # not enrolled in this course
    resp = client.post(
        marks_url(course.id), json=_body(outsider), headers=auth_headers(FACULTY_EMAIL)
    )
    assert resp.status_code == 422
    assert _mark_rows(db_session, course) == []


def test_duplicate_student_in_records_returns_422_and_stores_nothing(
    client, db_session, users, auth_headers, course
):
    sid = users["student_a"].student.id
    body = {
        "assessment_type": "quiz",
        "max_score": "10",
        "records": [{"student_id": sid, "score": "5"}, {"student_id": sid, "score": "6"}],
    }
    resp = client.post(marks_url(course.id), json=body, headers=auth_headers(FACULTY_EMAIL))
    assert resp.status_code == 422
    assert _mark_rows(db_session, course) == []


def test_empty_records_returns_422_and_stores_nothing(
    client, db_session, users, auth_headers, course
):
    body = {"assessment_type": "quiz", "max_score": "10", "records": []}
    resp = client.post(marks_url(course.id), json=body, headers=auth_headers(FACULTY_EMAIL))
    assert resp.status_code == 422
    assert _mark_rows(db_session, course) == []


# --- upsert (15.5) -------------------------------------------------------------------------------
def test_second_entry_wins_and_leaves_one_row(client, db_session, users, auth_headers, course):
    sid = users["student_a"].student.id
    h = auth_headers(FACULTY_EMAIL)
    first = client.post(marks_url(course.id), json=_body(sid, score="4"), headers=h)
    assert first.status_code == 200
    assert (first.json()["created_count"], first.json()["updated_count"]) == (1, 0)

    second = client.post(marks_url(course.id), json=_body(sid, score="9"), headers=h)
    assert second.status_code == 200
    assert (second.json()["created_count"], second.json()["updated_count"]) == (0, 1)

    rows = _mark_rows(db_session, course)
    assert len(rows) == 1
    assert float(rows[0].score) == 9.0


# --- publishing and visibility (9.6, 15.6, 15.7) --------------------------------------------------
def test_marks_unpublished_until_published(client, db_session, users, auth_headers, course):
    sid = users["student_a"].student.id
    client.post(
        marks_url(course.id), json=_body(sid), headers=auth_headers(FACULTY_EMAIL)
    )

    before = client.get("/api/v1/students/me/results", headers=auth_headers(STUDENT_A))
    assert before.status_code == 200
    assert all(c["course_id"] != course.id for c in before.json()["courses"])
    assert _mark_rows(db_session, course)[0].is_published is False

    pub = client.patch(publish_url(course.id), headers=auth_headers(FACULTY_EMAIL))
    assert pub.status_code == 200
    assert pub.json()["published_count"] == 1

    after = client.get("/api/v1/students/me/results", headers=auth_headers(STUDENT_A))
    mine = [c for c in after.json()["courses"] if c["course_id"] == course.id]
    assert len(mine) == 1
    assert [r["assessment_type"] for r in mine[0]["results"]] == ["quiz"]


def test_published_marks_visible_only_to_students_of_that_course(
    client, db_session, users, auth_headers, course
):
    sid = users["student_a"].student.id
    h = auth_headers(FACULTY_EMAIL)
    client.post(marks_url(course.id), json=_body(sid), headers=h)
    client.patch(publish_url(course.id), headers=h)

    other = client.get("/api/v1/students/me/results", headers=auth_headers(STUDENT_B))
    assert other.status_code == 200
    assert all(c["course_id"] != course.id for c in other.json()["courses"])


def test_second_publish_returns_zero(client, users, auth_headers, course):
    sid = users["student_a"].student.id
    h = auth_headers(FACULTY_EMAIL)
    client.post(marks_url(course.id), json=_body(sid), headers=h)
    assert client.patch(publish_url(course.id), headers=h).json()["published_count"] == 1
    again = client.patch(publish_url(course.id), headers=h)
    assert again.status_code == 200
    assert again.json()["published_count"] == 0


def test_publish_unknown_assessment_type_returns_422(client, users, auth_headers, course):
    resp = client.patch(
        publish_url(course.id),
        json={"assessment_type": "homework"},
        headers=auth_headers(FACULTY_EMAIL),
    )
    assert resp.status_code == 422
