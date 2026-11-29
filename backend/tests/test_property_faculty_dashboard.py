"""Property tests for the faculty dashboard aggregation.

# Feature: dashboards, Property 7: Faculty course and enrollment aggregation is faithful and isolated
**Validates: Requirements 5.3, 5.4, 5.7**

# Feature: dashboards, Property 8: Recent attendance reflects the most recent date per assigned course
**Validates: Requirements 5.5, 5.6**
"""
import itertools
from datetime import date, timedelta

import pytest
from hypothesis import HealthCheck, given, settings, strategies as st

from app.models.attendance import Attendance
from app.models.course import Course
from app.models.enrollment import Enrollment
from app.models.faculty import Faculty
from app.models.student import Student
from app.models.user import User
from app.services.dashboards import build_faculty_dashboard

BASE_DATE = date(2024, 1, 1)
N_STUDENTS = 4
_counter = itertools.count(1)


@pytest.fixture
def example_scope(db_session):
    """Return a factory opening a SAVEPOINT per Hypothesis example (rolled back after)."""
    from contextlib import contextmanager

    @contextmanager
    def scope():
        nested = db_session.begin_nested()
        try:
            yield db_session
        finally:
            nested.rollback()
            db_session.expire_all()

    return scope


def _make_user(db, role):
    n = next(_counter)
    user = User(
        email=f"prop{n}@example.test", password_hash="x", role=role, full_name=f"Person {n}"
    )
    db.add(user)
    db.flush()
    return user


def _make_world(db):
    """Two faculty members and a pool of students."""
    mine = Faculty(user_id=_make_user(db, "faculty").id, department="CS")
    other = Faculty(user_id=_make_user(db, "faculty").id, department="CS")
    students = []
    for _ in range(N_STUDENTS):
        n = next(_counter)
        students.append(
            Student(user_id=_make_user(db, "student").id, roll_number=f"P-{n}", program="BSSE")
        )
    db.add_all([mine, other, *students])
    db.flush()
    return mine, other, students


def _make_course(db, faculty):
    n = next(_counter)
    course = Course(code=f"PC{n}", title=f"Course {n}", faculty_id=faculty.id)
    db.add(course)
    db.flush()
    return course


# course spec: (assigned_to_me, set of enrolled student indexes)
course_specs = st.lists(
    st.tuples(st.booleans(), st.frozensets(st.integers(0, N_STUDENTS - 1))),
    max_size=6,
)


@settings(max_examples=30, deadline=None, suppress_health_check=list(HealthCheck))
@given(specs=course_specs)
def test_property_7_course_and_enrollment_aggregation(example_scope, specs):
    with example_scope() as db:
        mine, other, students = _make_world(db)
        expected_counts = {}
        my_students = set()
        other_ids = set()
        for assigned_to_me, enrolled in specs:
            course = _make_course(db, mine if assigned_to_me else other)
            for idx in enrolled:
                db.add(Enrollment(student_id=students[idx].id, course_id=course.id))
            if assigned_to_me:
                expected_counts[course.id] = len(enrolled)
                my_students |= enrolled
            else:
                other_ids.add(course.id)
        db.flush()

        result = build_faculty_dashboard(db, mine)

        got = {c.id: c.enrolled_students_count for c in result.assigned_courses}
        assert got == expected_counts
        assert len(result.assigned_courses) == len(expected_counts)
        assert result.total_enrolled_students == len(my_students)
        assert not other_ids & set(got)
        assert not other_ids & {r.course_id for r in result.recent_attendance}


# attendance spec per course: {(student idx, day offset): status}
attendance_maps = st.dictionaries(
    st.tuples(st.integers(0, N_STUDENTS - 1), st.integers(0, 4)),
    st.sampled_from(["present", "absent", "leave"]),
    max_size=12,
)


@settings(max_examples=30, deadline=None, suppress_health_check=list(HealthCheck))
@given(
    mine_maps=st.lists(attendance_maps, max_size=3),
    other_map=attendance_maps,
)
def test_property_8_recent_attendance_is_latest_date(example_scope, mine_maps, other_map):
    with example_scope() as db:
        mine, other, students = _make_world(db)

        def add_records(course, records):
            for (sidx, offset), status in records.items():
                db.add(
                    Attendance(
                        student_id=students[sidx].id,
                        course_id=course.id,
                        attendance_date=BASE_DATE + timedelta(days=offset),
                        status=status,
                    )
                )

        my_courses = []
        for records in mine_maps:
            course = _make_course(db, mine)
            add_records(course, records)
            my_courses.append((course, records))
        add_records(_make_course(db, other), other_map)
        db.flush()

        result = build_faculty_dashboard(db, mine)

        by_course = {r.course_id: r for r in result.recent_attendance}
        assert set(by_course) == {c.id for c, _ in my_courses}
        for course, records in my_courses:
            entry = by_course[course.id]
            if not records:
                assert entry.attendance_date is None
                assert (entry.present_count, entry.absent_count, entry.leave_count) == (0, 0, 0)
                continue
            latest = max(offset for (_, offset) in records)
            on_latest = [s for (_, o), s in records.items() if o == latest]
            assert entry.attendance_date == BASE_DATE + timedelta(days=latest)
            assert entry.present_count == on_latest.count("present")
            assert entry.absent_count == on_latest.count("absent")
            assert entry.leave_count == on_latest.count("leave")
