"""Endpoint tests for the Student Portal profile, courses, timetable, results and announcements.

Validates: Requirements 2.4, 2.5, 3.1, 3.3, 3.5, 3.6, 3.7, 3.9, 3.10, 4.7, 4.8, 5.6, 5.7,
7.6, 7.7, 7.10, 7.11, 8.7, 8.9, 8.10, 13.2, 13.3, 19.1-19.7
"""
from datetime import datetime, time, timedelta, timezone

import pytest

from app.core.security import hash_password
from app.models.announcement import Announcement
from app.models.course import Course
from app.models.enrollment import Enrollment
from app.models.mark import Mark
from app.models.student import Student
from app.models.timetable_slot import TimetableSlot
from app.models.user import User
from conftest import TEST_PASSWORD

ME = "/api/v1/students/me"
COURSES = f"{ME}/courses"
TIMETABLE = f"{ME}/timetable"
RESULTS = f"{ME}/results"
ANNOUNCEMENTS = f"{ME}/announcements"
GET_URLS = [ME, COURSES, TIMETABLE, RESULTS, ANNOUNCEMENTS]
ALL_REQUESTS = [("get", u) for u in GET_URLS] + [("patch", ME)]
BASE = datetime(2025, 1, 1, tzinfo=timezone.utc)
A = "student.a@example.test"
B = "student.b@example.test"


def _send(client, method, url, headers=None):
    if method == "patch":
        return client.patch(url, json={"phone": "03001234567"}, headers=headers)
    return client.get(url, headers=headers)


@pytest.fixture
def world(db_session, users):
    """Two courses (one per student), slots, marks and announcements for both students."""
    fid = users["faculty"].faculty_row.id
    c1 = Course(code="RD101", title="Read Course 1", faculty_id=fid)
    c2 = Course(code="RD102", title="Read Course 2", faculty_id=fid)
    db_session.add_all([c1, c2])
    db_session.flush()
    sa, sb = users["student_a"].student, users["student_b"].student
    db_session.add_all(
        [
            Enrollment(student_id=sa.id, course_id=c1.id),
            Enrollment(student_id=sb.id, course_id=c2.id),
            TimetableSlot(
                course_id=c1.id, day_of_week="Monday", start_time=time(9), end_time=time(10)
            ),
            TimetableSlot(
                course_id=c2.id, day_of_week="Tuesday", start_time=time(11), end_time=time(12)
            ),
            Mark(
                student_id=sa.id, course_id=c1.id, assessment_type="quiz", score=8,
                max_score=10, is_published=True, published_at=BASE,
            ),
            Mark(
                student_id=sb.id, course_id=c2.id, assessment_type="assignment", score=6,
                max_score=10, is_published=True, published_at=BASE,
            ),
            Announcement(
                course_id=c1.id, posted_by_user_id=users["faculty"].id,
                title="ann-for-a", body="b", created_at=BASE,
            ),
            Announcement(
                course_id=c2.id, posted_by_user_id=users["faculty"].id,
                title="ann-for-b", body="b", created_at=BASE,
            ),
        ]
    )
    db_session.flush()
    return {"c1": c1, "c2": c2, "sa": sa, "sb": sb}


# --- authentication / authorization ------------------------------------------------
@pytest.mark.parametrize("method,url", ALL_REQUESTS)
def test_student_token_succeeds(client, users, auth_headers, method, url):
    assert _send(client, method, url, auth_headers(A)).status_code == 200


@pytest.mark.parametrize("method,url", ALL_REQUESTS)
def test_no_token_returns_401(client, users, method, url):
    assert _send(client, method, url).status_code == 401


@pytest.mark.parametrize("method,url", ALL_REQUESTS)
@pytest.mark.parametrize("role", ["faculty", "hostel_admin", "system_admin"])
def test_other_roles_return_403(client, db_session, users, auth_headers, method, url, role):
    if role == "system_admin":
        db_session.add(
            User(
                email="sysadmin.read@example.test",
                password_hash=hash_password(TEST_PASSWORD),
                role="system_admin",
                full_name="Sys Admin",
            )
        )
        db_session.flush()
        email = "sysadmin.read@example.test"
    else:
        email = {"faculty": "faculty.a@example.test", "hostel_admin": "hostel.admin@example.test"}[
            role
        ]
    assert _send(client, method, url, auth_headers(email)).status_code == 403


# --- profile ------------------------------------------------------------------------
def test_get_profile(client, users, auth_headers):
    body = client.get(ME, headers=auth_headers(A)).json()
    assert body["roll_number"] == "TEST-001"
    assert body["full_name"] == "Aisha Khan"
    assert body["email"] == A
    assert "password_hash" not in body


def test_patch_phone_only(client, db_session, users, auth_headers):
    student = users["student_a"].student
    student.address = "House 1"
    db_session.flush()
    resp = client.patch(ME, json={"phone": "+923001234567"}, headers=auth_headers(A))
    assert resp.status_code == 200
    assert resp.json()["phone"] == "+923001234567"
    assert resp.json()["address"] == "House 1"
    assert client.get(ME, headers=auth_headers(A)).json()["phone"] == "+923001234567"


def test_patch_address_only(client, db_session, users, auth_headers):
    users["student_a"].student.phone = "03001234567"
    db_session.flush()
    resp = client.patch(ME, json={"address": "  12 Fictional Road  "}, headers=auth_headers(A))
    assert resp.status_code == 200
    assert resp.json()["address"] == "12 Fictional Road"
    assert resp.json()["phone"] == "03001234567"


@pytest.mark.parametrize("empty", [None, "", "   "])
def test_patch_clearing_a_value(client, db_session, users, auth_headers, empty):
    student = users["student_a"].student
    student.phone = "03001234567"
    student.address = "House 1"
    db_session.flush()
    resp = client.patch(ME, json={"phone": empty}, headers=auth_headers(A))
    assert resp.status_code == 200
    assert resp.json()["phone"] is None
    assert resp.json()["address"] == "House 1"
    resp = client.patch(ME, json={"address": empty}, headers=auth_headers(A))
    assert resp.status_code == 200
    assert resp.json()["address"] is None


@pytest.mark.parametrize(
    "field,value",
    [
        ("full_name", "Hacker"),
        ("roll_number", "HACK-1"),
        ("email", "hacker@example.test"),
        ("program", "MBA"),
    ],
)
def test_patch_protected_fields_rejected_and_data_unchanged(
    client, db_session, users, auth_headers, field, value
):
    before = client.get(ME, headers=auth_headers(A)).json()
    resp = client.patch(ME, json={"phone": "03001234567", field: value}, headers=auth_headers(A))
    assert resp.status_code == 422
    assert client.get(ME, headers=auth_headers(A)).json() == before
    resp = client.patch(ME, json={field: value}, headers=auth_headers(A))
    assert resp.status_code == 422
    assert client.get(ME, headers=auth_headers(A)).json() == before


@pytest.mark.parametrize("phone", ["abc", "12345", "1" * 16, "+12-345-6789", "0300 1234567"])
def test_patch_invalid_phone_returns_422(client, users, auth_headers, phone):
    before = client.get(ME, headers=auth_headers(A)).json()
    resp = client.patch(ME, json={"phone": phone}, headers=auth_headers(A))
    assert resp.status_code == 422
    assert client.get(ME, headers=auth_headers(A)).json() == before


def test_patch_empty_body_returns_422(client, users, auth_headers):
    assert client.patch(ME, json={}, headers=auth_headers(A)).status_code == 422


def test_patch_foreign_identifier_cannot_change_other_student(
    client, db_session, users, auth_headers
):
    other = users["student_b"].student
    other.phone = "03111111111"
    db_session.flush()
    for ident in ({"id": other.id}, {"student_id": other.id}, {"user_id": users["student_b"].id}):
        resp = client.patch(ME, json={"phone": "03009999999", **ident}, headers=auth_headers(A))
        assert resp.status_code == 422
    # Path/query identifiers are ignored: the JWT student is the one updated.
    resp = client.patch(
        f"{ME}?student_id={other.id}", json={"phone": "03009999999"}, headers=auth_headers(A)
    )
    assert resp.status_code == 200
    assert resp.json()["roll_number"] == "TEST-001"
    db_session.expire_all()
    assert db_session.get(Student, other.id).phone == "03111111111"
    assert client.get(ME, headers=auth_headers(B)).json()["phone"] == "03111111111"


# --- courses / timetable --------------------------------------------------------------
def test_courses_only_own(client, world, auth_headers):
    a = client.get(COURSES, headers=auth_headers(A)).json()
    b = client.get(COURSES, headers=auth_headers(B)).json()
    assert [c["code"] for c in a] == ["RD101"]
    assert [c["code"] for c in b] == ["RD102"]
    assert a[0]["faculty_full_name"] == "Dr. Sana Malik"
    assert set(a[0]) == {"id", "code", "title", "faculty_full_name"}


def test_timetable_only_own(client, world, auth_headers):
    a = client.get(TIMETABLE, headers=auth_headers(A)).json()
    b = client.get(TIMETABLE, headers=auth_headers(B)).json()
    assert [(s["course_code"], s["day_of_week"]) for s in a] == [("RD101", "Monday")]
    assert [(s["course_code"], s["day_of_week"]) for s in b] == [("RD102", "Tuesday")]


def test_empty_collections_for_unenrolled_student(client, users, auth_headers):
    assert client.get(COURSES, headers=auth_headers(A)).json() == []
    assert client.get(TIMETABLE, headers=auth_headers(A)).json() == []
    assert client.get(RESULTS, headers=auth_headers(A)).json() == {"courses": []}


# --- results ----------------------------------------------------------------------------
def test_results_only_own(client, world, auth_headers):
    a = client.get(RESULTS, headers=auth_headers(A)).json()["courses"]
    b = client.get(RESULTS, headers=auth_headers(B)).json()["courses"]
    assert [c["course_code"] for c in a] == ["RD101"]
    assert [r["assessment_type"] for r in a[0]["results"]] == ["quiz"]
    assert [c["course_code"] for c in b] == ["RD102"]
    assert [r["assessment_type"] for r in b[0]["results"]] == ["assignment"]


def test_unpublished_mark_never_appears_in_any_field(
    client, db_session, users, world, auth_headers
):
    sa = world["sa"]
    db_session.add(
        Mark(
            student_id=sa.id, course_id=world["c1"].id, assessment_type="final",
            score=1.23, max_score=77.77, is_published=False, published_at=None,
        )
    )
    db_session.flush()
    resp = client.get(RESULTS, headers=auth_headers(A))
    body = resp.json()["courses"][0]
    assert [r["assessment_type"] for r in body["results"]] == ["quiz"]
    assert float(body["total_score"]) == 8.0
    assert float(body["total_max_score"]) == 10.0
    assert float(body["percentage"]) == 80.0
    for needle in ("final", "77.77", "1.23"):
        assert needle not in resp.text


def test_course_with_only_unpublished_marks_is_omitted(
    client, db_session, users, world, auth_headers
):
    sa = world["sa"]
    extra = Course(code="RD103", title="Hidden Marks", faculty_id=users["faculty"].faculty_row.id)
    db_session.add(extra)
    db_session.flush()
    db_session.add_all(
        [
            Enrollment(student_id=sa.id, course_id=extra.id),
            Mark(
                student_id=sa.id, course_id=extra.id, assessment_type="midterm",
                score=5, max_score=10, is_published=False,
            ),
        ]
    )
    db_session.flush()
    resp = client.get(RESULTS, headers=auth_headers(A))
    assert [c["course_code"] for c in resp.json()["courses"]] == ["RD101"]
    assert "RD103" not in resp.text and "midterm" not in resp.text


# --- announcements ------------------------------------------------------------------------
def test_announcements_only_own_scope(client, db_session, users, world, auth_headers):
    db_session.add(
        Announcement(
            course_id=None, posted_by_user_id=users["faculty"].id, title="global", body="b",
            created_at=BASE + timedelta(days=1),
        )
    )
    db_session.flush()
    a = [x["title"] for x in client.get(ANNOUNCEMENTS, headers=auth_headers(A)).json()]
    b = [x["title"] for x in client.get(ANNOUNCEMENTS, headers=auth_headers(B)).json()]
    assert sorted(a) == ["ann-for-a", "global"]
    assert sorted(b) == ["ann-for-b", "global"]


def test_announcements_limit_applied(client, db_session, users, world, auth_headers):
    for i in range(5):
        db_session.add(
            Announcement(
                course_id=world["c1"].id, posted_by_user_id=users["faculty"].id,
                title=f"n{i}", body="b", created_at=BASE + timedelta(days=i + 1),
            )
        )
    db_session.flush()
    items = client.get(f"{ANNOUNCEMENTS}?limit=2", headers=auth_headers(A)).json()
    assert [x["title"] for x in items] == ["n4", "n3"]
    assert len(client.get(f"{ANNOUNCEMENTS}?limit=100", headers=auth_headers(A)).json()) == 6
    assert len(client.get(f"{ANNOUNCEMENTS}?limit=1", headers=auth_headers(A)).json()) == 1


@pytest.mark.parametrize("limit", ["0", "101", "-1", "abc", "1.5", ""])
def test_announcements_invalid_limit_returns_422(client, users, auth_headers, limit):
    resp = client.get(f"{ANNOUNCEMENTS}?limit={limit}", headers=auth_headers(A))
    assert resp.status_code == 422


# --- foreign identifiers are ignored -----------------------------------------------------
@pytest.mark.parametrize("url", [COURSES, TIMETABLE, RESULTS, ANNOUNCEMENTS, ME])
def test_foreign_student_identifier_in_query_is_ignored(client, world, auth_headers, url):
    own = client.get(url, headers=auth_headers(A)).json()
    sb = world["sb"]
    foreign = client.get(
        f"{url}?student_id={sb.id}&user_id={sb.user_id}&roll_number=TEST-002",
        headers=auth_headers(A),
    )
    assert foreign.status_code == 200
    assert foreign.json() == own


@pytest.mark.parametrize("url", [COURSES, TIMETABLE, RESULTS, ANNOUNCEMENTS])
def test_foreign_student_identifier_in_path_is_not_routed(client, world, auth_headers, url):
    sb = world["sb"]
    resp = client.get(url.replace("/me/", f"/{sb.id}/"), headers=auth_headers(A))
    assert resp.status_code in (404, 405, 422)
    assert "RD102" not in resp.text and "assignment" not in resp.text
