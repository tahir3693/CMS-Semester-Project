"""Property tests for the student dashboard selection rules.

Feature: dashboards, Properties 3, 4, 5 (services/dashboards.py).

**Validates: Requirements 3.6, 3.7, 3.8, 3.9, 3.10**

Each hypothesis example runs inside a SAVEPOINT that is rolled back, so the
per-test ``db_session`` fixture can be reused across examples.
"""
from contextlib import contextmanager
from datetime import datetime, timedelta, timezone
from itertools import count

from hypothesis import HealthCheck, given, settings, strategies as st

from app.models.announcement import Announcement
from app.models.course import Course
from app.models.enrollment import Enrollment
from app.models.hostel_application import HostelApplication
from app.models.mark import Mark
from app.services.dashboards import (
    select_latest_announcements,
    select_latest_application,
    select_latest_results,
)

BASE = datetime(2025, 1, 1, tzinfo=timezone.utc)
# Small offset range forces frequent timestamp ties.
offsets = st.integers(min_value=0, max_value=4)
SETTINGS = settings(
    max_examples=40, deadline=None, suppress_health_check=list(HealthCheck)
)
_codes = count()


@contextmanager
def rolled_back(db):
    nested = db.begin_nested()
    try:
        yield
    finally:
        nested.rollback()


def _make_courses(db, users, n):
    courses = [
        Course(
            code=f"PBT{next(_codes)}",
            title=f"Course {i}",
            faculty_id=users["faculty"].faculty_row.id,
        )
        for i in range(n)
    ]
    db.add_all(courses)
    db.flush()
    return courses


# Feature: dashboards, Property 3: Latest results are the newest published marks
mark_spec = st.tuples(
    st.sampled_from(["a", "b"]),  # owner
    st.booleans(),  # is_published
    offsets,  # published_at offset
)


@SETTINGS
@given(specs=st.lists(mark_spec, max_size=12))
def test_property_3_latest_results(db_session, users, specs):
    db = db_session
    with rolled_back(db):
        sid = {"a": users["student_a"].student.id, "b": users["student_b"].student.id}
        # One course per mark: (student, course, assessment_type) is unique and
        # assessment_type is restricted to the four allowed values.
        courses = _make_courses(db, users, len(specs))
        marks = [
            Mark(
                student_id=sid[owner],
                course_id=courses[i].id,
                assessment_type="quiz",
                score=5,
                max_score=10,
                is_published=published,
                published_at=BASE + timedelta(days=off) if published else None,
            )
            for i, (owner, published, off) in enumerate(specs)
        ]
        db.add_all(marks)
        db.flush()

        expected = sorted(
            (m for m in marks if m.student_id == sid["a"] and m.is_published),
            key=lambda m: (m.published_at, m.id),
            reverse=True,
        )[:3]
        actual = [m.id for m, _ in select_latest_results(db, sid["a"])]
        assert actual == [m.id for m in expected]


# Feature: dashboards, Property 4: Latest announcements are the newest visible ones
ann_spec = st.tuples(
    st.integers(min_value=-1, max_value=2),  # -1 -> course_id NULL, else course index
    offsets,  # created_at offset
)


@SETTINGS
@given(
    specs=st.lists(ann_spec, max_size=12),
    enrolled=st.sets(st.integers(min_value=0, max_value=2)),
)
def test_property_4_latest_announcements(db_session, users, specs, enrolled):
    db = db_session
    with rolled_back(db):
        courses = _make_courses(db, users, 3)
        db.add_all(
            Enrollment(student_id=users["student_a"].student.id, course_id=courses[i].id)
            for i in enrolled
        )
        anns = [
            Announcement(
                course_id=None if idx < 0 else courses[idx].id,
                posted_by_user_id=users["faculty"].id,
                title=f"t{i}",
                body="body",
                created_at=BASE + timedelta(hours=off),
            )
            for i, (idx, off) in enumerate(specs)
        ]
        db.add_all(anns)
        db.flush()

        visible_ids = {courses[i].id for i in enrolled}
        expected = sorted(
            (a for a in anns if a.course_id is None or a.course_id in visible_ids),
            key=lambda a: (a.created_at, a.id),
            reverse=True,
        )[:3]
        actual = [a.id for a, _ in select_latest_announcements(db, sorted(visible_ids))]
        assert actual == [a.id for a in expected]


# Feature: dashboards, Property 5: Latest hostel application selection
app_spec = st.tuples(
    st.sampled_from(["a", "b"]),
    offsets,
    st.sampled_from(["pending", "approved", "rejected"]),
)


@SETTINGS
@given(specs=st.lists(app_spec, max_size=10))
def test_property_5_latest_application(db_session, users, specs):
    db = db_session
    with rolled_back(db):
        sid = {"a": users["student_a"].student.id, "b": users["student_b"].student.id}
        # At most one pending/approved application per student (partial unique
        # index); further active specs for the same student are dropped.
        has_active = set()
        kept = []
        for owner, off, status in specs:
            if status in ("pending", "approved"):
                if owner in has_active:
                    continue
                has_active.add(owner)
            kept.append((owner, off, status))
        apps = [
            HostelApplication(
                student_id=sid[owner],
                status=status,
                submitted_at=BASE + timedelta(days=off),
            )
            for owner, off, status in kept
        ]
        db.add_all(apps)
        db.flush()

        own = [a for a in apps if a.student_id == sid["a"]]
        expected = max(own, key=lambda a: (a.submitted_at, a.id)) if own else None
        actual = select_latest_application(db, sid["a"])
        if expected is None:
            assert actual is None
        else:
            assert actual is not None and actual.id == expected.id
