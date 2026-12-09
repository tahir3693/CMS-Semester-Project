"""Feature: student-portal, Properties 8-10: results filtering/aggregation, ordering, isolation.

**Validates: Requirements 7.1, 7.2, 7.3, 7.4, 7.5, 7.6, 7.7, 7.8, 7.9, 7.12, 13.1, 13.2, 13.3**
"""
import uuid
from datetime import datetime, timedelta, timezone
from decimal import Decimal
from typing import get_args

from hypothesis import HealthCheck, given, settings, strategies as st

from app.models.course import Course
from app.models.enrollment import Enrollment
from app.models.mark import Mark
from app.schemas.marks import AssessmentType
from app.services.grade import calculate_grade, course_percentage

# (student, course, assessment_type) is unique, so a course holds at most one
# mark per allowed type for a student.
ASSESSMENT_TYPES = get_args(AssessmentType)

URL = "/api/v1/students/me/results"
BASE_TIME = datetime(2024, 3, 1, 9, 0, tzinfo=timezone.utc)

# One mark: (max_score, score fraction in 0..1 as integer percent, published?, minute offset)
mark_st = st.tuples(
    st.integers(min_value=1, max_value=100),
    st.integers(min_value=0, max_value=100),
    st.booleans(),
    st.integers(min_value=0, max_value=5),  # small range so published_at ties occur
)
course_marks_st = st.lists(mark_st, min_size=0, max_size=len(ASSESSMENT_TYPES))


def _make_course(db, faculty_id):
    course = Course(
        code=f"R{uuid.uuid4().hex[:10]}".upper(),
        title="Results Course",
        faculty_id=faculty_id,
    )
    db.add(course)
    db.flush()
    return course


def _add_marks(db, student, course, marks):
    """Insert marks in order (ids ascend) and return the created rows' expectations."""
    created = []
    for i, (max_score, pct, published, minute) in enumerate(marks):
        score = (Decimal(max_score) * pct / 100).quantize(Decimal("0.01"))
        published_at = BASE_TIME + timedelta(minutes=minute) if published else None
        mark = Mark(
            student_id=student.id,
            course_id=course.id,
            assessment_type=ASSESSMENT_TYPES[i],
            score=score,
            max_score=Decimal(max_score),
            is_published=published,
            published_at=published_at,
        )
        db.add(mark)
        db.flush()
        created.append(mark)
    return created


def _setup_student(db, student, faculty_id, per_course_marks, enroll=True):
    """Create one course per marks list. Returns [(course, [Mark])]."""
    result = []
    for marks in per_course_marks:
        course = _make_course(db, faculty_id)
        if enroll:
            db.add(Enrollment(student_id=student.id, course_id=course.id))
            db.flush()
        result.append((course, _add_marks(db, student, course, marks)))
    return result


@settings(max_examples=25, deadline=None, suppress_health_check=list(HealthCheck))
@given(per_course_marks=st.lists(course_marks_st, min_size=0, max_size=4))
def test_property_8_published_only_correctly_aggregated(
    client, db_session, users, auth_headers, per_course_marks
):
    # Feature: student-portal, Property 8: Published results only, correctly aggregated
    nested = db_session.begin_nested()
    try:
        student = users["student_a"].student
        setup = _setup_student(
            db_session, student, users["faculty"].faculty_row.id, per_course_marks
        )
        resp = client.get(URL, headers=auth_headers(users["student_a"].email))
        assert resp.status_code == 200, resp.text
        body = resp.json()

        expected = {
            course.id: [m for m in marks if m.is_published]
            for course, marks in setup
            if any(m.is_published for m in marks)
        }
        assert {c["course_id"] for c in body["courses"]} == set(expected)
        assert len(body["courses"]) == len(expected)

        for item in body["courses"]:
            pubs = expected[item["course_id"]]
            assert {r["assessment_type"] for r in item["results"]} == {
                m.assessment_type for m in pubs
            }
            assert Decimal(item["total_score"]) == sum((m.score for m in pubs), Decimal(0))
            assert Decimal(item["total_max_score"]) == sum((m.max_score for m in pubs), Decimal(0))
            pct = course_percentage((m.score, m.max_score) for m in pubs)
            assert item["percentage"] == f"{pct:.2f}"
            assert item["grade"] == calculate_grade(pct)

        # Types are unique per course, so the exact set match above already
        # proves no unpublished mark appears; also check the row count.
        for item in body["courses"]:
            assert len(item["results"]) == len(expected[item["course_id"]])
        if not expected:
            assert body["courses"] == []
    finally:
        nested.rollback()


@settings(max_examples=25, deadline=None, suppress_health_check=list(HealthCheck))
@given(
    per_course_marks=st.lists(
        st.lists(mark_st, min_size=1, max_size=len(ASSESSMENT_TYPES)), min_size=1, max_size=4
    )
)
def test_property_9_results_ordering(
    client, db_session, users, auth_headers, per_course_marks
):
    # Feature: student-portal, Property 9: Results ordering
    nested = db_session.begin_nested()
    try:
        student = users["student_a"].student
        setup = _setup_student(
            db_session, student, users["faculty"].faculty_row.id, per_course_marks
        )
        resp = client.get(URL, headers=auth_headers(users["student_a"].email))
        assert resp.status_code == 200, resp.text
        courses = resp.json()["courses"]

        codes = [c["course_code"] for c in courses]
        assert codes == sorted(codes)

        by_id = {course.id: marks for course, marks in setup}
        for item in courses:
            pubs = [m for m in by_id[item["course_id"]] if m.is_published]
            expected = [m.assessment_type for m in sorted(pubs, key=lambda m: (m.published_at, m.id))]
            assert [r["assessment_type"] for r in item["results"]] == expected
            times = [r["published_at"] for r in item["results"]]
            assert times == sorted(times)
    finally:
        nested.rollback()


@settings(max_examples=25, deadline=None, suppress_health_check=list(HealthCheck))
@given(
    own_marks=st.lists(course_marks_st, min_size=0, max_size=3),
    unenrolled_marks=st.lists(course_marks_st, min_size=0, max_size=2),
    other_marks=st.lists(course_marks_st, min_size=1, max_size=3),
    share_course=st.booleans(),
    where=st.sampled_from(["query", "body", "header"]),
)
def test_property_10_results_isolation(
    client, db_session, users, auth_headers, own_marks, unenrolled_marks,
    other_marks, share_course, where,
):
    # Feature: student-portal, Property 10: Results isolation
    nested = db_session.begin_nested()
    try:
        a, b = users["student_a"].student, users["student_b"].student
        faculty_id = users["faculty"].faculty_row.id

        own = _setup_student(db_session, a, faculty_id, own_marks)
        # A has marks in courses A is not enrolled in.
        unenrolled = _setup_student(db_session, a, faculty_id, unenrolled_marks, enroll=False)
        # B's marks, in B-only courses and (optionally) in A's enrolled courses.
        other = _setup_student(db_session, b, faculty_id, other_marks)
        if share_course:
            for course, _ in own:
                db_session.add(Enrollment(student_id=b.id, course_id=course.id))
                db_session.flush()
                other.append((course, _add_marks(db_session, b, course, [(50, 80, True, 1)])))

        headers = dict(auth_headers(users["student_a"].email))
        supplied = {"student_id": b.id, "user_id": users["student_b"].id}
        kwargs = {}
        if where == "query":
            kwargs["params"] = supplied
        elif where == "body":
            kwargs["json"] = supplied
        else:
            headers["X-Student-Id"] = str(b.id)
        resp = client.request("GET", URL, headers=headers, **kwargs)
        assert resp.status_code == 200, resp.text
        body = resp.json()

        expected_ids = {
            course.id for course, marks in own if any(m.is_published for m in marks)
        }
        assert {c["course_id"] for c in body["courses"]} == expected_ids
        # Assessment type names repeat across courses, so compare each course's
        # results exactly against A's own published marks (type, score, max_score).
        def _key(score, max_score, assessment_type):
            return (assessment_type, Decimal(score), Decimal(max_score))

        for item in body["courses"]:
            own_pubs = [
                m for course, ms in own if course.id == item["course_id"]
                for m in ms if m.is_published
            ]
            assert len(item["results"]) == len(own_pubs)
            assert sorted(
                _key(r["score"], r["max_score"], r["assessment_type"]) for r in item["results"]
            ) == sorted(_key(m.score, m.max_score, m.assessment_type) for m in own_pubs)
    finally:
        nested.rollback()
