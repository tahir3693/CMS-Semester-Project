"""Permission matrix for every guarded route (final-polish).

Section 1: authentication and role matrix (Properties 2 and 3).
Section 2 (task 3.2) appends ownership and leak tests below.
"""

import re
from datetime import datetime, timedelta, timezone

import pytest

from app.core.security import create_access_token, hash_password
from app.main import app
from app.models.course import Course
from app.models.faculty import Faculty
from app.models.user import User

from conftest import TEST_PASSWORD

try:
    from tests.route_inventory import iter_routes
except ModuleNotFoundError:  # tests/ is not a package under rootdir import mode
    from route_inventory import iter_routes

ALL_ROLES = ("student", "faculty", "hostel_admin", "system_admin")

GUARDED_ROUTES = [r for r in iter_routes(app) if not r.is_public]
COURSE_SCOPED_ROUTES = [r for r in GUARDED_ROUTES if r.course_scoped]


def _route_id(route):
    return f"{route.method} {route.path}"


def _url(route, **overrides):
    """Fill every ``{param}`` of the route path (default 1)."""
    return re.sub(
        r"\{(\w+)\}", lambda m: str(overrides.get(m.group(1), 1)), route.path
    )


def _call(client, route, headers=None, **overrides):
    return client.request(
        route.method, _url(route, **overrides), headers=headers or {}, json={}
    )


def _bearer(token):
    return {"Authorization": f"Bearer {token}"}


# ---------------------------------------------------------------------------
# Fixtures
# ---------------------------------------------------------------------------
@pytest.fixture
def role_headers(db_session, users, auth_headers):
    """Bearer headers for one user of each role (adds a system_admin user)."""
    admin = User(
        email="system.admin@example.test",
        password_hash=hash_password(TEST_PASSWORD),
        role="system_admin",
        full_name="Sara Sysadmin",
    )
    db_session.add(admin)
    db_session.flush()
    return {
        "student": auth_headers(users["student_a"].email),
        "faculty": auth_headers(users["faculty"].email),
        "hostel_admin": auth_headers(users["hostel_admin"].email),
        "system_admin": auth_headers(admin.email),
    }


@pytest.fixture
def foreign_course(db_session, users):
    """A course taught by a different faculty member than ``users['faculty']``."""
    other_user = User(
        email="faculty.b@example.test",
        password_hash=hash_password(TEST_PASSWORD),
        role="faculty",
        full_name="Dr. Imran Qureshi",
    )
    db_session.add(other_user)
    db_session.flush()
    other = Faculty(user_id=other_user.id, department="Mathematics")
    db_session.add(other)
    db_session.flush()
    course = Course(code="MTH999", title="Fictional Calculus", faculty_id=other.id)
    db_session.add(course)
    db_session.flush()
    return course


# ---------------------------------------------------------------------------
# Feature: final-polish, Property 2: Missing or invalid credentials yield 401
# **Validates: Requirements 1.2, 1.5, 2.6, 5.2**
# ---------------------------------------------------------------------------
def _invalid_token_headers(user_id):
    now = datetime.now(timezone.utc)
    return {
        "no_header": {},
        "empty_bearer": {"Authorization": "Bearer "},
        "garbage_token": _bearer("not.a.jwt"),
        "basic_scheme": {"Authorization": "Basic dXNlcjpwYXNz"},
        "wrong_signature": _bearer(
            create_access_token(user_id, "student", secret="not-the-app-secret-xyz")
        ),
        "expired": _bearer(
            create_access_token(
                user_id, "student", now=now - timedelta(days=1), expires_minutes=1
            )
        ),
        "unknown_user": _bearer(create_access_token(2_000_000_000, "student")),
    }


def test_guarded_routes_found():
    assert GUARDED_ROUTES, "no guarded routes discovered"
    assert COURSE_SCOPED_ROUTES, "no course-scoped routes discovered"


@pytest.mark.parametrize("route", GUARDED_ROUTES, ids=_route_id)
def test_missing_or_invalid_credentials_yield_401(client, users, route):
    # Feature: final-polish, Property 2
    for name, headers in _invalid_token_headers(users["student_a"].id).items():
        resp = _call(client, route, headers=headers)
        assert resp.status_code == 401, (
            f"{_route_id(route)} with {name} returned {resp.status_code}, expected 401"
        )


# ---------------------------------------------------------------------------
# Feature: final-polish, Property 3: Disallowed role yields 403
# **Validates: Requirements 1.3, 1.6, 1.7, 5.3, 5.5**
# ---------------------------------------------------------------------------
@pytest.mark.parametrize("route", GUARDED_ROUTES, ids=_route_id)
def test_disallowed_role_yields_403(client, role_headers, route):
    # Feature: final-polish, Property 3
    disallowed = [r for r in ALL_ROLES if r not in route.allowed_roles]
    assert disallowed, f"{_route_id(route)} allows every role"
    for role in disallowed:
        resp = _call(client, route, headers=role_headers[role])
        assert resp.status_code == 403, (
            f"{_route_id(route)} as {role} returned {resp.status_code}, expected 403"
        )


# ---------------------------------------------------------------------------
# Feature: final-polish, Property 3 (course ownership)
# **Validates: Requirements 1.3, 5.3**
# ---------------------------------------------------------------------------
@pytest.mark.parametrize("route", COURSE_SCOPED_ROUTES, ids=_route_id)
def test_faculty_on_unassigned_course_yields_403(
    client, role_headers, foreign_course, route
):
    # Feature: final-polish, Property 3
    resp = _call(
        client, route, headers=role_headers["faculty"], course_id=foreign_course.id
    )
    assert resp.status_code == 403, (
        f"{_route_id(route)} on a course the faculty does not teach returned "
        f"{resp.status_code}, expected 403"
    )


# ===========================================================================
# Section 2 (task 3.2): ownership and leak tests
# ===========================================================================
import json  # noqa: E402
from datetime import date  # noqa: E402

from hypothesis import HealthCheck, given, settings, strategies as st  # noqa: E402

from app.models.attendance import Attendance  # noqa: E402
from app.models.complaint import Complaint  # noqa: E402
from app.models.enrollment import Enrollment  # noqa: E402
from app.models.hostel_allocation import HostelAllocation  # noqa: E402
from app.models.hostel_application import HostelApplication  # noqa: E402
from app.models.hostel_bed import HostelBed  # noqa: E402
from app.models.hostel_room import HostelRoom  # noqa: E402
from app.models.mark import Mark  # noqa: E402

STUDENT_ROUTES = {
    "attendance": "/api/v1/students/me/attendance",
    "results": "/api/v1/students/me/results",
    "hostel": "/api/v1/students/me/hostel",
    "complaints": "/api/v1/students/me/complaints",
    "profile": "/api/v1/students/me",
    "courses": "/api/v1/students/me/courses",
    "dashboard": "/api/v1/students/me/dashboard",
}
# Markers that exist only in student B's records.
B_MARKERS = ("TEST-002", "Bilal", "midterm", "shared", "B-special", "B-complaint")
A_MARKERS = ("TEST-001", "Aisha", "quiz", "A-special", "A-complaint")


@pytest.fixture
def owned_data(db_session, users):
    """Distinct attendance, published marks, hostel application and complaint per student."""
    a, b = users["student_a"].student, users["student_b"].student
    course = Course(
        code="CS777", title="Fictional Systems", faculty_id=users["faculty"].faculty_row.id
    )
    db_session.add(course)
    db_session.flush()
    db_session.add_all(
        [Enrollment(student_id=a.id, course_id=course.id), Enrollment(student_id=b.id, course_id=course.id)]
    )
    now = datetime.now(timezone.utc)
    db_session.add_all(
        [Attendance(student_id=a.id, course_id=course.id, attendance_date=date(2025, 3, d), status="present") for d in (3, 4, 5)]
        + [Attendance(student_id=b.id, course_id=course.id, attendance_date=date(2025, 3, d), status="absent") for d in (3, 4)]
        + [
            Mark(student_id=a.id, course_id=course.id, assessment_type="quiz", score=80, max_score=100, is_published=True, published_at=now),
            Mark(student_id=b.id, course_id=course.id, assessment_type="midterm", score=33, max_score=100, is_published=True, published_at=now),
            HostelApplication(student_id=a.id, preferred_room_type="single", special_requirements="A-special"),
            HostelApplication(student_id=b.id, preferred_room_type="shared", special_requirements="B-special"),
            Complaint(student_id=a.id, description="A-complaint leaking tap"),
            Complaint(student_id=b.id, description="B-complaint broken lamp"),
        ]
    )
    db_session.flush()
    return {"a": a, "b": b, "course": course}


def _get(client, headers, url, params=None):
    resp = client.get(url, headers=headers, params=params)
    assert resp.status_code == 200, f"{url} -> {resp.status_code} {resp.text}"
    return resp.json()


# Feature: final-polish, Property 5: Students only receive their own records
# **Validates: Requirements 2.4, 2.5**
_param_names = st.sampled_from(
    ["student_id", "user_id", "id", "faculty_id", "course_id", "roll_number", "limit", "x"]
)
_param_values = st.one_of(st.integers(-5, 10**6).map(str), st.text(max_size=12))
extra_params = st.dictionaries(_param_names, _param_values, max_size=4)


@pytest.mark.parametrize("name", ["attendance", "results", "hostel", "complaints", "profile", "courses", "dashboard"])
@settings(max_examples=15, deadline=None, suppress_health_check=[HealthCheck.function_scoped_fixture])
@given(params=extra_params)
def test_students_only_receive_own_records(client, users, auth_headers, owned_data, name, params):
    # Feature: final-polish, Property 5
    url = STUDENT_ROUTES[name]
    a_head = auth_headers(users["student_a"].email)
    b_head = auth_headers(users["student_b"].email)
    other_ids = {"student_id": owned_data["b"].id, "user_id": users["student_b"].id}
    hostile = {**params, **other_ids}

    baseline_a = _get(client, a_head, url)
    baseline_b = _get(client, b_head, url)
    for extra in (params, hostile):
        resp = client.get(url, headers=a_head, params=extra)
        # Unknown params are ignored; a bad "limit" is the only allowed rejection.
        assert resp.status_code in (200, 422), resp.text
        if resp.status_code == 200:
            assert resp.json() == baseline_a
    text = json.dumps(baseline_a)
    for marker in B_MARKERS:
        assert marker not in text, f"{name}: student A response contains {marker!r}"
    assert json.dumps(baseline_b) != text or name == "courses"
    for marker in A_MARKERS:
        assert marker not in json.dumps(baseline_b), f"{name}: student B response contains {marker!r}"


def test_attendance_and_results_are_per_student(client, users, auth_headers, owned_data):
    # Feature: final-polish, Property 5
    a = _get(client, auth_headers(users["student_a"].email), STUDENT_ROUTES["results"])
    b = _get(client, auth_headers(users["student_b"].email), STUDENT_ROUTES["results"])
    assert [r["assessment_type"] for c in a["courses"] for r in c["results"]] == ["quiz"]
    assert [r["assessment_type"] for c in b["courses"] for r in c["results"]] == ["midterm"]
    a_att = json.dumps(_get(client, auth_headers(users["student_a"].email), STUDENT_ROUTES["attendance"]))
    b_att = json.dumps(_get(client, auth_headers(users["student_b"].email), STUDENT_ROUTES["attendance"]))
    assert a_att != b_att


# Feature: final-polish, Property 7: Response bodies never contain password_hash
# **Validates: Requirements 3.4, 5.8**
def _leaks(node, hashes):
    if isinstance(node, dict):
        for key, value in node.items():
            if "password_hash" in str(key) or _leaks(value, hashes):
                return True
        return False
    if isinstance(node, list):
        return any(_leaks(v, hashes) for v in node)
    if isinstance(node, str):
        return "password_hash" in node or any(h in node for h in hashes)
    return False


@pytest.mark.parametrize("route", GUARDED_ROUTES, ids=_route_id)
def test_no_response_contains_password_hash(client, db_session, role_headers, owned_data, users, route):
    # Feature: final-polish, Property 7
    hashes = [u.password_hash for u in db_session.query(User).all()]
    for role in sorted(route.allowed_roles):
        resp = _call(client, route, headers=role_headers[role], course_id=owned_data["course"].id)
        assert not resp.text.startswith("Traceback")
        try:
            body = resp.json()
        except ValueError:
            body = resp.text
        assert not _leaks(body, hashes), f"{_route_id(route)} as {role} leaks a password hash"
        assert "password_hash" not in resp.text


def test_login_responses_never_contain_password_hash(client, db_session, users):
    # Feature: final-polish, Property 7
    hashes = [u.password_hash for u in db_session.query(User).all()]
    ok = client.post("/api/v1/auth/login", json={"email": users["student_a"].email, "password": TEST_PASSWORD})
    bad = client.post("/api/v1/auth/login", json={"email": users["student_a"].email, "password": "wrong-pass"})
    assert ok.status_code == 200 and bad.status_code == 401
    for resp in (ok, bad):
        assert not _leaks(resp.json(), hashes)


# Client-supplied identity fields on student write routes are ignored (never trusted)
# **Validates: Requirements 2.4, 2.5**
@pytest.mark.parametrize("field", ["user_id", "student_id", "faculty_id"])
def test_hostel_application_ignores_client_identity(client, db_session, users, auth_headers, field):
    # Feature: final-polish, Property 5
    a, b = users["student_a"].student, users["student_b"].student
    foreign = {"user_id": users["student_b"].id, "student_id": b.id, "faculty_id": b.id}[field]
    resp = client.post(
        "/api/v1/students/me/hostel/application",
        headers=auth_headers(users["student_a"].email),
        json={"preferred_room_type": "single", field: foreign},
    )
    assert resp.status_code in (201, 422), resp.text
    assert db_session.query(HostelApplication).filter_by(student_id=b.id).count() == 0
    created = db_session.query(HostelApplication).filter_by(student_id=a.id).count()
    assert created == (1 if resp.status_code == 201 else 0)


@pytest.mark.parametrize("field", ["user_id", "student_id", "faculty_id"])
def test_complaint_ignores_client_identity(client, db_session, users, auth_headers, field):
    # Feature: final-polish, Property 5
    a, b = users["student_a"].student, users["student_b"].student
    room = HostelRoom(room_number="R-LEAK", capacity=2, building="Main")
    db_session.add(room)
    db_session.flush()
    bed = HostelBed(room_id=room.id, bed_label="B1")
    app_a = HostelApplication(student_id=a.id, status="approved", preferred_room_type="single")
    db_session.add_all([bed, app_a])
    db_session.flush()
    db_session.add(HostelAllocation(application_id=app_a.id, bed_id=bed.id, active=True))
    db_session.flush()
    foreign = {"user_id": users["student_b"].id, "student_id": b.id, "faculty_id": b.id}[field]
    resp = client.post(
        "/api/v1/students/me/complaints",
        headers=auth_headers(users["student_a"].email),
        json={"description": "Fan is noisy", field: foreign},
    )
    assert resp.status_code in (201, 422), resp.text
    assert db_session.query(Complaint).filter_by(student_id=b.id).count() == 0
    created = db_session.query(Complaint).filter_by(student_id=a.id).count()
    assert created == (1 if resp.status_code == 201 else 0)


@pytest.mark.parametrize("field", ["user_id", "student_id", "faculty_id", "id", "roll_number"])
def test_profile_patch_ignores_client_identity(client, db_session, users, auth_headers, field):
    # Feature: final-polish, Property 5
    a, b = users["student_a"].student, users["student_b"].student
    resp = client.patch(
        "/api/v1/students/me",
        headers=auth_headers(users["student_a"].email),
        json={"phone": "+923001234567", field: b.id if field != "roll_number" else "HACK-1"},
    )
    assert resp.status_code in (200, 422), resp.text
    db_session.refresh(a)
    db_session.refresh(b)
    assert b.phone is None and b.roll_number == "TEST-002"
    assert a.roll_number == "TEST-001"
    if resp.status_code == 200:
        assert resp.json()["id"] == a.id
