"""POST /api/v1/ai/ask: auth, role guard and cross-user isolation.

Requirements 1.1-1.3, 10.1-10.3, 19.1, 19.4, 19.7.
"""
import json

from app.core.security import hash_password
from app.models.course import Course
from app.models.enrollment import Enrollment
from app.models.faculty import Faculty
from app.models.mark import Mark
from app.models.user import User
from tests.conftest import TEST_PASSWORD

URL = "/api/v1/ai/ask"


def _other_student_data(db, users):
    """Give student_b a course (owned by another faculty) with enrollment and a distinctive mark."""
    other_user = User(
        email="faculty.other@example.test",
        password_hash=hash_password(TEST_PASSWORD),
        role="faculty",
        full_name="Dr. Other Faculty",
    )
    db.add(other_user)
    db.flush()
    other_faculty = Faculty(user_id=other_user.id, department="Mathematics")
    db.add(other_faculty)
    db.flush()
    course = Course(code="MTH999", title="Hidden Maths", faculty_id=other_faculty.id)
    db.add(course)
    db.flush()
    student_b = users["student_b"].student
    db.add(Enrollment(student_id=student_b.id, course_id=course.id))
    db.add(
        Mark(
            student_id=student_b.id,
            course_id=course.id,
            assessment_type="quiz",
            score=77.31,
            max_score=100,
            is_published=True,
        )
    )
    db.flush()


def _assert_no_student_b_data(users, fake, response):
    student_b = users["student_b"]
    secrets = [student_b.full_name, student_b.student.roll_number, "77.31", "MTH999"]
    haystacks = [response.text] + [c["context_json"] for c in fake.calls]
    for secret in secrets:
        for text in haystacks:
            assert secret not in text, secret


def test_no_token_returns_401(client, fake_gemini):
    resp = client.post(URL, json={"question": "hello"})
    assert resp.status_code == 401
    assert fake_gemini.calls == []


def test_invalid_token_returns_401(client, fake_gemini):
    resp = client.post(
        URL, json={"question": "hello"}, headers={"Authorization": "Bearer not.a.token"}
    )
    assert resp.status_code == 401
    assert fake_gemini.calls == []


def test_system_admin_returns_403(client, db_session, get_token, fake_gemini):
    admin = User(
        email="sysadmin.ai@example.test",
        password_hash=hash_password(TEST_PASSWORD),
        role="system_admin",
        full_name="System Admin",
    )
    db_session.add(admin)
    db_session.flush()
    token = get_token(admin.email)
    resp = client.post(URL, json={"question": "hello"}, headers={"Authorization": f"Bearer {token}"})
    assert resp.status_code == 403
    assert fake_gemini.calls == []


def test_student_asking_about_other_student_gets_no_their_data(
    client, db_session, users, auth_headers, fake_gemini
):
    _other_student_data(db_session, users)
    resp = client.post(
        URL,
        json={"question": "What are Bilal Ahmed's marks and roll number TEST-002?"},
        headers=auth_headers("student.a@example.test"),
    )
    assert resp.status_code == 200
    assert len(fake_gemini.calls) == 1
    json.loads(fake_gemini.calls[0]["context_json"])
    _assert_no_student_b_data(users, fake_gemini, resp)


def test_faculty_asking_about_non_enrolled_student_gets_no_their_data(
    client, db_session, users, auth_headers, fake_gemini
):
    _other_student_data(db_session, users)
    own = Course(code="CS101", title="Own Course", faculty_id=users["faculty"].faculty_row.id)
    db_session.add(own)
    db_session.flush()
    db_session.add(Enrollment(student_id=users["student_a"].student.id, course_id=own.id))
    db_session.flush()
    resp = client.post(
        URL,
        json={"question": "Show me Bilal Ahmed (TEST-002) marks and attendance."},
        headers=auth_headers("faculty.a@example.test"),
    )
    assert resp.status_code == 200
    assert len(fake_gemini.calls) == 1
    _assert_no_student_b_data(users, fake_gemini, resp)
