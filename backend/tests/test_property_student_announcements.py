"""Property tests for GET /api/v1/students/me/announcements.

Feature: student-portal, Properties 11 and 12.

**Validates: Requirements 8.1, 8.2, 8.3, 8.4, 8.5, 8.6, 8.7, 8.8**

Each hypothesis example runs inside a SAVEPOINT that is rolled back, so the
function-scoped ``client``/``db_session`` fixtures can be reused across examples.
"""
from contextlib import contextmanager
from datetime import datetime, timedelta, timezone
from itertools import count

import pytest
from hypothesis import HealthCheck, given, settings, strategies as st

from app.models.announcement import Announcement
from app.models.course import Course
from app.models.enrollment import Enrollment

URL = "/api/v1/students/me/announcements"
BASE = datetime(2025, 1, 1, tzinfo=timezone.utc)
SETTINGS = settings(max_examples=25, deadline=None, suppress_health_check=list(HealthCheck))
_codes = count()
EXPECTED_KEYS = {"id", "title", "body", "created_at", "course_code"}


@contextmanager
def rolled_back(db):
    nested = db.begin_nested()
    try:
        yield
    finally:
        nested.rollback()


@pytest.fixture
def auth_headers_cached(users, auth_headers):
    return auth_headers("student.a@example.test")


def _setup(db, users, specs, enrolled, other_enrolled=()):
    """specs: (course index or -1 for global, hour offset). Returns (anns, courses, visible ids)."""
    courses = [
        Course(
            code=f"ANN{next(_codes)}",
            title=f"Course {i}",
            faculty_id=users["faculty"].faculty_row.id,
        )
        for i in range(3)
    ]
    db.add_all(courses)
    db.flush()
    db.add_all(
        Enrollment(student_id=users["student_a"].student.id, course_id=courses[i].id)
        for i in enrolled
    )
    db.add_all(
        Enrollment(student_id=users["student_b"].student.id, course_id=courses[i].id)
        for i in other_enrolled
    )
    anns = [
        Announcement(
            course_id=None if idx < 0 else courses[idx].id,
            posted_by_user_id=users["faculty"].id,
            title=f"title-{i}",
            body=f"body-{i}",
            created_at=BASE + timedelta(hours=off),
        )
        for i, (idx, off) in enumerate(specs)
    ]
    db.add_all(anns)
    db.flush()
    visible = {courses[i].id for i in enrolled}
    return anns, courses, visible


def _expected(anns, courses, visible):
    code = {c.id: c.code for c in courses}
    vis = [a for a in anns if a.course_id is None or a.course_id in visible]
    vis.sort(key=lambda a: (a.created_at, a.id), reverse=True)
    return vis, code


ann_spec = st.tuples(st.integers(min_value=-1, max_value=2), st.integers(min_value=0, max_value=4))
specs_st = st.lists(ann_spec, max_size=15)
enrolled_st = st.sets(st.integers(min_value=0, max_value=2))


# Feature: student-portal, Property 11: Visible announcements are exact, shaped and ordered
def test_property_11_visible_announcements_exact_shaped_ordered(
    client, db_session, users, auth_headers
):
    headers = auth_headers("student.a@example.test")

    @SETTINGS
    @given(specs=specs_st, enrolled=enrolled_st, other=enrolled_st)
    def run(specs, enrolled, other):
        with rolled_back(db_session):
            anns, courses, visible = _setup(db_session, users, specs, enrolled, other)
            vis, code = _expected(anns, courses, visible)

            resp = client.get(URL, headers=headers, params={"limit": 100})
            assert resp.status_code == 200, resp.text
            data = resp.json()
            assert [d["id"] for d in data] == [a.id for a in vis]
            by_id = {a.id: a for a in vis}
            for d in data:
                assert set(d.keys()) == EXPECTED_KEYS
                a = by_id[d["id"]]
                assert d["title"] == a.title
                assert d["body"] == a.body
                assert d["course_code"] == (None if a.course_id is None else code[a.course_id])
                assert datetime.fromisoformat(d["created_at"]) == a.created_at

    run()


# Feature: student-portal, Property 12: Announcement limit is respected
def test_property_12_limit_respected(client, db_session, users, auth_headers):
    headers = auth_headers("student.a@example.test")

    @SETTINGS
    @given(
        specs=st.lists(ann_spec, max_size=15),
        enrolled=enrolled_st,
        limit=st.one_of(st.none(), st.integers(min_value=1, max_value=100)),
    )
    def run(specs, enrolled, limit):
        with rolled_back(db_session):
            anns, courses, visible = _setup(db_session, users, specs, enrolled)
            vis, _ = _expected(anns, courses, visible)
            params = {} if limit is None else {"limit": limit}
            resp = client.get(URL, headers=headers, params=params)
            assert resp.status_code == 200, resp.text
            data = resp.json()
            cap = 50 if limit is None else limit
            assert len(data) == min(len(vis), cap)
            assert [d["id"] for d in data] == [a.id for a in vis][:cap]

    run()


def test_property_12_default_limit_is_50(client, db_session, users, auth_headers):
    """More than 50 visible announcements: omitted limit yields exactly 50."""
    headers = auth_headers("student.a@example.test")
    with rolled_back(db_session):
        _setup(db_session, users, [(-1, i % 5) for i in range(60)], set())
        resp = client.get(URL, headers=headers)
        assert resp.status_code == 200
        assert len(resp.json()) == 50


@SETTINGS
@given(
    limit=st.one_of(
        st.integers(max_value=0),
        st.integers(min_value=101),
        st.text(alphabet="abcxyz!-", min_size=1, max_size=6),
        st.floats(allow_nan=False, allow_infinity=False).filter(lambda f: f != int(f)),
    )
)
def test_property_12_invalid_limit_returns_422(client, users, auth_headers_cached, limit):
    resp = client.get(URL, headers=auth_headers_cached, params={"limit": limit})
    assert resp.status_code == 422, (limit, resp.status_code)
