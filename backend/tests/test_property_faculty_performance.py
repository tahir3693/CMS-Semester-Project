"""Property test for the faculty performance view.

The ``db_session`` fixture is rolled back per test, not per Hypothesis example,
so every example creates uniquely named rows and only inspects its own course.
"""
import itertools
from datetime import date, timedelta
from decimal import Decimal

from hypothesis import HealthCheck, given, settings, strategies as st
from sqlalchemy import func, select

from app.core.security import hash_password
from app.models.attendance import Attendance
from app.models.course import Course
from app.models.enrollment import Enrollment
from app.models.mark import Mark
from app.models.student import Student
from app.models.user import User
from app.services.attendance import attendance_percentage
from app.services.marks import summarize_marks
from app.services.performance import classify_performance

_counter = itertools.count(1)
SETTINGS = dict(max_examples=100, deadline=None, suppress_health_check=list(HealthCheck))
BASE_DATE = date(2024, 1, 1)
N_STUDENTS = 4
ASSESSMENTS = ["quiz", "assignment", "midterm", "final"]
STATUS_VALUES = ["Normal", "Needs Attention", "At Risk"]

attendance_maps = st.dictionaries(
    st.tuples(st.integers(0, N_STUDENTS - 1), st.integers(0, 9)),
    st.sampled_from(["present", "absent", "leave"]),
    max_size=30,
)


@st.composite
def mark_maps(draw):
    """{(student idx, assessment): (score, max_score)} with 0 <= score <= max_score."""
    out = {}
    keys = draw(
        st.lists(
            st.tuples(st.integers(0, N_STUDENTS - 1), st.sampled_from(ASSESSMENTS)),
            unique=True,
            max_size=12,
        )
    )
    for key in keys:
        max_cents = draw(st.integers(1, 10_000))
        score_cents = draw(st.integers(0, max_cents))
        out[key] = (Decimal(score_cents) / 100, Decimal(max_cents) / 100)
    return out


def _setup(db, faculty_id):
    tag = next(_counter)
    course = Course(code=f"FP{tag:06d}", title="Performance Property", faculty_id=faculty_id)
    db.add(course)
    db.flush()
    students = []
    # Created in reverse so insertion order differs from roll number order.
    for i in reversed(range(N_STUDENTS)):
        user = User(
            email=f"fp{tag}x{i}@example.test",
            password_hash=hash_password("Passw0rd!demo"),
            role="student",
            full_name=f"Student {tag}-{i}",
        )
        db.add(user)
        db.flush()
        s = Student(user_id=user.id, roll_number=f"P{tag:06d}{i:03d}", program="BSSE")
        db.add(s)
        db.flush()
        db.add(Enrollment(student_id=s.id, course_id=course.id))
        students.append((i, s))
    db.flush()
    return course, [s for _, s in sorted(students, key=lambda t: t[0])]


def _counts(db):
    return (
        db.scalar(select(func.count()).select_from(Attendance)),
        db.scalar(select(func.count()).select_from(Mark)),
    )


def _get(client, headers, course_id, status=None):
    params = {"status": status} if status else {}
    resp = client.get(f"/api/v1/courses/{course_id}/performance", headers=headers, params=params)
    assert resp.status_code == 200, resp.text
    return resp.json()


# Feature: faculty-portal, Property 10: Performance view agrees with the services
# **Validates: Requirements 13.2, 13.3, 13.4, 13.5, 13.6, 13.7, 13.8, 13.9, 13.10**
@settings(**SETTINGS)
@given(att=attendance_maps, marks=mark_maps(), flt=st.sampled_from([None] + STATUS_VALUES))
def test_property_10_performance_view_agrees_with_services(
    client, db_session, users, auth_headers, att, marks, flt
):
    course, students = _setup(db_session, users["faculty"].faculty_row.id)
    for (sidx, offset), status in att.items():
        db_session.add(
            Attendance(
                student_id=students[sidx].id,
                course_id=course.id,
                attendance_date=BASE_DATE + timedelta(days=offset),
                status=status,
            )
        )
    for (sidx, assessment), (score, max_score) in marks.items():
        db_session.add(
            Mark(
                student_id=students[sidx].id,
                course_id=course.id,
                assessment_type=assessment,
                score=score,
                max_score=max_score,
            )
        )
    db_session.flush()
    headers = auth_headers(users["faculty"].email)
    before = _counts(db_session)

    body = _get(client, headers, course.id)
    assert body["course_id"] == course.id
    entries = body["students"]
    assert [e["roll_number"] for e in entries] == sorted(s.roll_number for s in students)
    by_id = {e["student_id"]: e for e in entries}
    assert set(by_id) == {s.id for s in students}

    expected_status = {}
    for idx, s in enumerate(students):
        e = by_id[s.id]
        statuses = [v for (i, _), v in att.items() if i == idx]
        pairs = [v for (i, _), v in marks.items() if i == idx]
        if not statuses:
            assert e["attendance_percentage"] is None
            att_pct = None
        else:
            att_pct = attendance_percentage(statuses.count("present"), len(statuses))
            assert Decimal(e["attendance_percentage"]) == att_pct
        if not pairs:
            assert e["average_marks_percentage"] is None
            marks_pct = None
        else:
            marks_pct = summarize_marks(pairs).percentage
            assert Decimal(e["average_marks_percentage"]) == marks_pct
        expected_status[s.id] = classify_performance(att_pct, marks_pct)
        assert e["status"] == expected_status[s.id]

    if flt is not None:
        filtered = _get(client, headers, course.id, flt)["students"]
        assert [e["student_id"] for e in filtered] == [
            e["student_id"] for e in entries if expected_status[e["student_id"]] == flt
        ]
        assert all(e["status"] == flt for e in filtered)

    db_session.expire_all()
    assert _counts(db_session) == before
