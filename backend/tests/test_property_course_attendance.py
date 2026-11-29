"""Feature: dashboards, Properties 9-12: course attendance roster, ownership, upsert, atomicity.

**Validates: Requirements 6.2, 7.1, 7.2, 7.3, 7.5, 8.1, 8.2, 8.3, 8.6, 8.7, 8.8, 8.10**

The ``db_session`` fixture is rolled back per *test*, not per Hypothesis example,
so every example creates uniquely named rows (counter-based) and assertions
only look at the course created by that example.
"""
import itertools
from datetime import date

from hypothesis import HealthCheck, given, settings, strategies as st
from sqlalchemy import select

from app.core.security import hash_password
from app.models.attendance import Attendance
from app.models.course import Course
from app.models.enrollment import Enrollment
from app.models.faculty import Faculty
from app.models.student import Student
from app.models.user import User

_counter = itertools.count(1)
STATUSES = ["present", "absent", "leave"]
SETTINGS = dict(max_examples=25, deadline=None, suppress_health_check=list(HealthCheck))
ATT_DATE = date(2024, 3, 15)

statuses = st.sampled_from(STATUSES)


def _new_students(db, n, numbers=None):
    """Create n fictional students; returns list of Student rows."""
    tag = next(_counter)
    students = []
    for i in range(n):
        num = numbers[i] if numbers is not None else i
        user = User(
            email=f"ca{tag}x{i}@example.test",
            password_hash=hash_password("Passw0rd!demo"),
            role="student",
            full_name=f"Student {tag}-{i}",
        )
        db.add(user)
        db.flush()
        s = Student(user_id=user.id, roll_number=f"R{tag:06d}{num:05d}", program="BSSE")
        db.add(s)
        students.append(s)
    db.flush()
    return students


def _new_course(db, faculty_id):
    course = Course(code=f"CA{next(_counter):06d}", title="Property Course", faculty_id=faculty_id)
    db.add(course)
    db.flush()
    return course


def _enroll(db, course, students):
    for s in students:
        db.add(Enrollment(student_id=s.id, course_id=course.id))
    db.flush()


def _rows(db, course_id, d=ATT_DATE):
    return sorted(
        db.execute(
            select(Attendance.student_id, Attendance.status).where(
                Attendance.course_id == course_id, Attendance.attendance_date == d
            )
        ).all()
    )


def _url(course_id):
    return f"/api/v1/courses/{course_id}/attendance"


# Feature: dashboards, Property 9: Course attendance roster is complete, correctly matched and ordered
@settings(**SETTINGS)
@given(
    numbers=st.lists(st.integers(0, 99999), min_size=0, max_size=8, unique=True),
    data=st.data(),
)
def test_property_9_roster_complete_matched_ordered(
    client, db_session, users, auth_headers, numbers, data
):
    owner = users["faculty"].faculty_row
    course = _new_course(db_session, owner.id)
    students = _new_students(db_session, len(numbers), numbers)
    _enroll(db_session, course, students)
    # An unrelated, non-enrolled student must never appear.
    outsider = _new_students(db_session, 1)[0]

    recorded = {}
    for s in students:
        st_choice = data.draw(st.one_of(st.none(), statuses))
        if st_choice is not None:
            recorded[s.id] = st_choice
            db_session.add(
                Attendance(
                    student_id=s.id, course_id=course.id, attendance_date=ATT_DATE, status=st_choice
                )
            )
    db_session.flush()

    resp = client.get(
        _url(course.id),
        params={"date": ATT_DATE.isoformat()},
        headers=auth_headers(users["faculty"].email),
    )
    assert resp.status_code == 200, resp.text
    roster = resp.json()["students"]

    ids = [e["student_id"] for e in roster]
    assert sorted(ids) == sorted(s.id for s in students)
    assert len(ids) == len(set(ids))
    assert outsider.id not in ids
    assert [e["roll_number"] for e in roster] == sorted(s.roll_number for s in students)
    for e in roster:
        assert e["status"] == recorded.get(e["student_id"])


# Feature: dashboards, Property 10: Course ownership guards access by faculty
@settings(**SETTINGS)
@given(
    n=st.integers(1, 5),
    records=st.lists(statuses, min_size=1, max_size=5),
    method=st.sampled_from(["GET", "POST"]),
)
def test_property_10_non_owner_gets_403_and_nothing_stored(
    client, db_session, users, auth_headers, n, records, method
):
    # Course belongs to a different faculty member than the caller.
    other_user = User(
        email=f"ca{next(_counter)}f@example.test",
        password_hash=hash_password("Passw0rd!demo"),
        role="faculty",
        full_name="Other Faculty",
    )
    db_session.add(other_user)
    db_session.flush()
    other_fac = Faculty(user_id=other_user.id, department="Mathematics")
    db_session.add(other_fac)
    db_session.flush()
    course = _new_course(db_session, other_fac.id)
    students = _new_students(db_session, n)
    _enroll(db_session, course, students)

    headers = auth_headers(users["faculty"].email)
    before = _rows(db_session, course.id)
    if method == "GET":
        resp = client.get(_url(course.id), params={"date": ATT_DATE.isoformat()}, headers=headers)
    else:
        body = {
            "attendance_date": ATT_DATE.isoformat(),
            "records": [
                {"student_id": s.id, "status": records[i % len(records)]}
                for i, s in enumerate(students)
            ],
        }
        resp = client.post(_url(course.id), json=body, headers=headers)
    assert resp.status_code == 403, resp.text
    assert _rows(db_session, course.id) == before == []


# Feature: dashboards, Property 11: Attendance upsert is idempotent and matches input exactly
@settings(**SETTINGS)
@given(data=st.data(), n=st.integers(1, 6))
def test_property_11_upsert_idempotent_and_exact(
    client, db_session, users, auth_headers, n, data
):
    course = _new_course(db_session, users["faculty"].faculty_row.id)
    students = _new_students(db_session, n)
    _enroll(db_session, course, students)
    headers = auth_headers(users["faculty"].email)

    # Pre-existing rows for some students (so the upsert has updates to do).
    for s in students:
        if data.draw(st.booleans()):
            db_session.add(
                Attendance(
                    student_id=s.id,
                    course_id=course.id,
                    attendance_date=ATT_DATE,
                    status=data.draw(statuses),
                )
            )
    db_session.flush()

    subset = data.draw(st.lists(st.sampled_from(students), min_size=1, max_size=n, unique_by=lambda s: s.id))
    pairs = [(s.id, data.draw(statuses)) for s in subset]
    untouched = {
        sid: stt for sid, stt in _rows(db_session, course.id) if sid not in {p[0] for p in pairs}
    }
    body = {
        "attendance_date": ATT_DATE.isoformat(),
        "records": [{"student_id": sid, "status": stt} for sid, stt in pairs],
    }

    r1 = client.post(_url(course.id), json=body, headers=headers)
    assert r1.status_code == 200, r1.text
    after_first = _rows(db_session, course.id)
    r2 = client.post(_url(course.id), json=body, headers=headers)
    assert r2.status_code == 200, r2.text
    after_second = _rows(db_session, course.id)

    assert after_first == after_second
    expected = {**untouched, **dict(pairs)}
    assert dict(after_second) == expected
    assert len(after_second) == len(expected)  # exactly one row per student
    assert r2.json()["created_count"] == 0
    assert r2.json()["updated_count"] == len(pairs)


# Feature: dashboards, Property 12: Invalid attendance batches are rejected atomically
@settings(**SETTINGS)
@given(
    data=st.data(),
    n=st.integers(1, 5),
    kind=st.sampled_from(["duplicate", "non_enrolled"]),
)
def test_property_12_invalid_batches_rejected_atomically(
    client, db_session, users, auth_headers, n, kind, data
):
    course = _new_course(db_session, users["faculty"].faculty_row.id)
    students = _new_students(db_session, n)
    _enroll(db_session, course, students)
    outsider = _new_students(db_session, 1)[0]
    headers = auth_headers(users["faculty"].email)

    # Seed one existing row so "unchanged" also covers updates.
    db_session.add(
        Attendance(
            student_id=students[0].id,
            course_id=course.id,
            attendance_date=ATT_DATE,
            status="present",
        )
    )
    db_session.flush()
    before = _rows(db_session, course.id)

    valid = [{"student_id": s.id, "status": data.draw(statuses)} for s in students]
    if kind == "duplicate":
        dup = data.draw(st.sampled_from(students))
        records = valid + [{"student_id": dup.id, "status": data.draw(statuses)}]
    else:
        records = valid + [{"student_id": outsider.id, "status": data.draw(statuses)}]
    # Put the invalid entry at a random position, valid ones may precede it.
    shift = data.draw(st.integers(0, len(records) - 1))
    records = records[shift:] + records[:shift]

    resp = client.post(
        _url(course.id),
        json={"attendance_date": ATT_DATE.isoformat(), "records": records},
        headers=headers,
    )
    assert resp.status_code == 422, resp.text
    assert _rows(db_session, course.id) == before
