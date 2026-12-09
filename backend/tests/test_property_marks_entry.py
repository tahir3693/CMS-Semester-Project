"""Property tests for POST /api/v1/courses/{id}/marks.

The ``db_session`` fixture is rolled back per test, not per Hypothesis example,
so every example creates uniquely named rows and only inspects its own course.
"""
import itertools
from datetime import datetime, timezone
from decimal import Decimal

from hypothesis import HealthCheck, given, settings, strategies as st
from sqlalchemy import select

from app.core.security import hash_password
from app.models.course import Course
from app.models.enrollment import Enrollment
from app.models.mark import Mark
from app.models.student import Student
from app.models.user import User

_counter = itertools.count(1)
SETTINGS = dict(max_examples=100, deadline=None, suppress_health_check=list(HealthCheck))
N_STUDENTS = 4
TYPES = ["quiz", "assignment", "midterm", "final"]

assessment_types = st.sampled_from(TYPES)
cents = st.integers(0, 100000).map(lambda n: Decimal(n) / 100)  # 0.00 .. 1000.00
max_scores = st.integers(1, 100000).map(lambda n: Decimal(n) / 100)  # 0.01 .. 1000.00


@st.composite
def valid_requests(draw):
    """A valid request body: type, max_score and unique-student records."""
    max_score = draw(max_scores)
    idxs = draw(st.lists(st.integers(0, N_STUDENTS - 1), min_size=1, max_size=N_STUDENTS, unique=True))
    records = []
    for i in idxs:
        score = Decimal(draw(st.integers(0, int(max_score * 100)))) / 100
        records.append((i, score))
    return {"assessment_type": draw(assessment_types), "max_score": max_score, "records": records}


# Pre-existing state per student: None (no row), "unpublished" or "published".
preexisting = st.lists(
    st.sampled_from([None, "unpublished", "published"]), min_size=N_STUDENTS, max_size=N_STUDENTS
)


def _setup(db, faculty_id):
    tag = next(_counter)
    course = Course(code=f"ME{tag:06d}", title="Marks Entry Property", faculty_id=faculty_id)
    db.add(course)
    db.flush()
    students = []
    for i in range(N_STUDENTS + 1):  # the last student is not enrolled
        user = User(
            email=f"me{tag}x{i}@example.test",
            password_hash=hash_password("Passw0rd!demo"),
            role="student",
            full_name=f"Student {tag}-{i}",
        )
        db.add(user)
        db.flush()
        s = Student(user_id=user.id, roll_number=f"M{tag:06d}{i:03d}", program="BSSE")
        db.add(s)
        db.flush()
        if i < N_STUDENTS:
            db.add(Enrollment(student_id=s.id, course_id=course.id))
        students.append(s)
    db.flush()
    return course, students


def _preseed(db, course, students, states, assessment_type):
    for s, state in zip(students, states):
        if state is None:
            continue
        db.add(
            Mark(
                student_id=s.id,
                course_id=course.id,
                assessment_type=assessment_type,
                score=Decimal("1.00"),
                max_score=Decimal("10.00"),
                is_published=state == "published",
                published_at=datetime(2024, 1, 1, tzinfo=timezone.utc) if state == "published" else None,
            )
        )
    db.flush()


def _snapshot(db, course_id):
    db.expire_all()
    rows = db.execute(select(Mark).where(Mark.course_id == course_id)).scalars().all()
    return {
        (m.student_id, m.assessment_type): (
            m.id, m.score, m.max_score, m.is_published, m.published_at
        )
        for m in rows
    }


def _body(req, students):
    return {
        "assessment_type": req["assessment_type"],
        "max_score": str(req["max_score"]),
        "records": [{"student_id": students[i].id, "score": str(sc)} for i, sc in req["records"]],
    }


def _post(client, headers, course_id, body):
    return client.post(f"/api/v1/courses/{course_id}/marks", json=body, headers=headers)


# Feature: faculty-portal, Property 6: Marks entry is idempotent and the last values win
# **Validates: Requirements 7.1, 7.2, 7.3, 7.4, 7.5, 7.6**
@settings(**SETTINGS)
@given(states=preexisting, requests=st.lists(valid_requests(), min_size=1, max_size=3))
def test_property_6_marks_entry_idempotent_last_values_win(
    client, db_session, users, auth_headers, states, requests
):
    course, students = _setup(db_session, users["faculty"].faculty_row.id)
    headers = auth_headers(users["faculty"].email)
    _preseed(db_session, course, students, states, requests[0]["assessment_type"])

    expected = {}  # (student_id, type) -> (score, max_score, is_published, published_at)
    for (sid, atype), (_id, sc, mx, pub, pat) in _snapshot(db_session, course.id).items():
        expected[(sid, atype)] = (sc, mx, pub, pat)

    for req in requests:
        before = dict(expected)
        resp = _post(client, headers, course.id, _body(req, students))
        assert resp.status_code == 200, resp.text
        out = resp.json()

        created = updated = 0
        for i, score in req["records"]:
            key = (students[i].id, req["assessment_type"])
            if key in expected:
                _, _, pub, pat = expected[key]
                updated += 1
            else:
                pub, pat = False, None  # new rows start unpublished
                created += 1
            expected[key] = (score, req["max_score"], pub, pat)
        assert out["created_count"] == created
        assert out["updated_count"] == updated
        assert len(out["records"]) == len(req["records"])

        after = _snapshot(db_session, course.id)
        assert set(after) == set(expected)  # one row per student/type
        for key, (sc, mx, pub, pat) in expected.items():
            _id, a_sc, a_mx, a_pub, a_pat = after[key]
            assert (a_sc, a_mx, a_pub, a_pat) == (sc, mx, pub, pat)
        # Rows not named in the request are untouched.
        touched = {(students[i].id, req["assessment_type"]) for i, _ in req["records"]}
        for key in set(before) - touched:
            assert after[key][1:] == before[key]

        # Sending the same request again changes nothing (idempotent).
        snap = _snapshot(db_session, course.id)
        again = _post(client, headers, course.id, _body(req, students))
        assert again.status_code == 200, again.text
        assert again.json()["created_count"] == 0
        assert again.json()["updated_count"] == len(req["records"])
        assert _snapshot(db_session, course.id) == snap


@st.composite
def invalid_requests(draw):
    kind = draw(
        st.sampled_from(
            [
                "score_above_max",
                "negative_score",
                "max_not_positive",
                "bad_type",
                "empty_records",
                "not_enrolled",
                "duplicate_student",
                "score_three_decimals",
                "max_above_1000",
            ]
        )
    )
    return kind, draw(valid_requests())


def _make_invalid(kind, req, students):
    body = _body(req, students)
    first = body["records"][0]
    if kind == "score_above_max":
        first["score"] = str(req["max_score"] + Decimal("0.01"))
    elif kind == "negative_score":
        first["score"] = "-0.01"
    elif kind == "max_not_positive":
        body["max_score"] = "0"
    elif kind == "bad_type":
        body["assessment_type"] = "project"
    elif kind == "empty_records":
        body["records"] = []
    elif kind == "not_enrolled":
        body["records"].append({"student_id": students[N_STUDENTS].id, "score": "0"})
    elif kind == "duplicate_student":
        body["records"].append(dict(first))
    elif kind == "score_three_decimals":
        first["score"] = "0.001"
    elif kind == "max_above_1000":
        body["max_score"] = "1000.01"
        first["score"] = "0"
    return body


# Feature: faculty-portal, Property 7: Invalid marks requests store nothing
# **Validates: Requirements 7.7, 7.8, 7.9, 7.10, 7.11, 7.12, 7.13**
@settings(**SETTINGS)
@given(states=preexisting, invalid=invalid_requests())
def test_property_7_invalid_marks_requests_store_nothing(
    client, db_session, users, auth_headers, states, invalid
):
    kind, req = invalid
    course, students = _setup(db_session, users["faculty"].faculty_row.id)
    headers = auth_headers(users["faculty"].email)
    _preseed(db_session, course, students, states, req["assessment_type"])
    before = _snapshot(db_session, course.id)

    resp = _post(client, headers, course.id, _make_invalid(kind, req, students))

    assert resp.status_code == 422, f"{kind}: {resp.status_code} {resp.text}"
    assert _snapshot(db_session, course.id) == before
