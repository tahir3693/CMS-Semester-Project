"""Feature: faculty-portal, Properties 8-9: publishing marks and student result visibility.

**Validates: Requirements 9.1, 9.2, 9.3, 9.4, 9.5, 9.7, 9.8, 9.9**
"""
import uuid
from datetime import datetime, timezone
from decimal import Decimal
from typing import get_args

from hypothesis import HealthCheck, given, settings, strategies as st

from app.models.course import Course
from app.models.enrollment import Enrollment
from app.models.mark import Mark
from app.schemas.marks import AssessmentType

TYPES = get_args(AssessmentType)
BASE_TIME = datetime(2024, 3, 1, 9, 0, tzinfo=timezone.utc)
N_COURSES = 3
N_STUDENTS = 2

# One slot per (course, student, assessment type): None = no mark, else is_published.
SLOTS = N_COURSES * N_STUDENTS * len(TYPES)
slots_st = st.lists(st.sampled_from([None, False, True]), min_size=SLOTS, max_size=SLOTS)


def _make_courses(db, faculty_id):
    courses = []
    for _ in range(N_COURSES):
        course = Course(
            code=f"P{uuid.uuid4().hex[:10]}".upper(), title="Publish Course", faculty_id=faculty_id
        )
        db.add(course)
        courses.append(course)
    db.flush()
    return courses


def _make_marks(db, courses, students, slots, enrolled=None):
    """Insert marks per slot. Returns {mark.id: mark}."""
    it = iter(slots)
    created = {}
    for course in courses:
        for student in students:
            for idx, atype in enumerate(TYPES):
                state = next(it)
                if state is None:
                    continue
                mark = Mark(
                    student_id=student.id,
                    course_id=course.id,
                    assessment_type=atype,
                    score=Decimal(10 * (idx + 1)),
                    max_score=Decimal(100),
                    is_published=state,
                    published_at=BASE_TIME if state else None,
                )
                db.add(mark)
                created[id(mark)] = mark
    db.flush()
    return {m.id: m for m in created.values()}


def _snapshot(db, course_ids):
    db.expire_all()
    return {
        m.id: (m.course_id, m.student_id, m.assessment_type, m.is_published, m.published_at)
        for m in db.query(Mark).filter(Mark.course_id.in_(course_ids)).all()
    }


@settings(
    max_examples=100,
    deadline=None,
    suppress_health_check=list(HealthCheck),
)
@given(
    slots=slots_st,
    filter_type=st.sampled_from([None, *TYPES]),
    send_empty_body=st.booleans(),
)
def test_property_8_publish_matching_unpublished_only(
    client, db_session, users, auth_headers, slots, filter_type, send_empty_body
):
    # Feature: faculty-portal, Property 8: Publishing publishes exactly the matching unpublished marks
    # The publish endpoint commits (which closes any outer savepoint), so no nested rollback here.
    # Each example uses brand-new courses and the snapshot is scoped to them.
    if True:
        headers = auth_headers(users["faculty"].email)
        students = [users["student_a"].student, users["student_b"].student]
        courses = _make_courses(db_session, users["faculty"].faculty_row.id)
        _make_marks(db_session, courses, students, slots)
        target = courses[0]
        url = f"/api/v1/courses/{target.id}/marks/publish"
        kwargs = {}
        if filter_type is not None:
            kwargs["json"] = {"assessment_type": filter_type}
        elif send_empty_body:
            kwargs["json"] = {}

        course_ids = [c.id for c in courses]
        before = _snapshot(db_session, course_ids)
        expected_ids = {
            mid
            for mid, (cid, _s, atype, pub, _t) in before.items()
            if cid == target.id and not pub and (filter_type is None or atype == filter_type)
        }

        resp = client.patch(url, headers=headers, **kwargs)
        assert resp.status_code == 200, resp.text
        assert resp.json()["published_count"] == len(expected_ids)

        after = _snapshot(db_session, course_ids)
        assert after.keys() == before.keys()
        for mid, row in after.items():
            if mid in expected_ids:
                assert row[3] is True
                assert row[4] is not None
            else:
                # Already published marks, other types and other courses are unchanged.
                assert row == before[mid]

        # Idempotent: a second identical request publishes nothing and changes nothing.
        resp2 = client.patch(url, headers=headers, **kwargs)
        assert resp2.status_code == 200, resp2.text
        assert resp2.json()["published_count"] == 0
        assert _snapshot(db_session, course_ids) == after


@settings(
    max_examples=100,
    deadline=None,
    suppress_health_check=list(HealthCheck),
)
@given(
    slots=slots_st,
    enrolled_a=st.lists(st.booleans(), min_size=N_COURSES, max_size=N_COURSES),
    enrolled_b=st.lists(st.booleans(), min_size=N_COURSES, max_size=N_COURSES),
)
def test_property_9_results_show_published_marks_of_enrolled_courses(
    client, db_session, users, auth_headers, slots, enrolled_a, enrolled_b
):
    # Feature: faculty-portal, Property 9: Student results show exactly the published marks of enrolled courses
    nested = db_session.begin_nested()
    try:
        headers = auth_headers(users["student_a"].email)
        a, b = users["student_a"].student, users["student_b"].student
        courses = _make_courses(db_session, users["faculty"].faculty_row.id)
        marks = _make_marks(db_session, courses, [a, b], slots)
        for flags, student in ((enrolled_a, a), (enrolled_b, b)):
            for course, enrolled in zip(courses, flags):
                if enrolled:
                    db_session.add(Enrollment(student_id=student.id, course_id=course.id))
        db_session.flush()

        enrolled_ids = {c.id for c, e in zip(courses, enrolled_a) if e}
        expected = {
            (m.course_id, m.assessment_type, m.score, m.max_score)
            for m in marks.values()
            if m.student_id == a.id and m.is_published and m.course_id in enrolled_ids
        }

        resp = client.get("/api/v1/students/me/results", headers=headers)
        assert resp.status_code == 200, resp.text
        actual = [
            (
                item["course_id"],
                r["assessment_type"],
                Decimal(r["score"]),
                Decimal(r["max_score"]),
            )
            for item in resp.json()["courses"]
            for r in item["results"]
        ]
        assert len(actual) == len(set(actual))
        assert set(actual) == expected
    finally:
        nested.rollback()
