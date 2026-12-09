"""Property tests for the faculty attendance summary, dates list and correction.

The ``db_session`` fixture is rolled back per test, not per Hypothesis example,
so every example creates uniquely named rows and only inspects its own course.
"""
import itertools
from datetime import date, timedelta
from decimal import Decimal

from hypothesis import HealthCheck, given, settings, strategies as st
from sqlalchemy import select

from app.core.security import hash_password
from app.models.attendance import Attendance
from app.models.course import Course
from app.models.enrollment import Enrollment
from app.models.student import Student
from app.models.user import User
from app.services.attendance import attendance_percentage

_counter = itertools.count(1)
STATUSES = ["present", "absent", "leave"]
SETTINGS = dict(max_examples=100, deadline=None, suppress_health_check=list(HealthCheck))
BASE_DATE = date(2024, 1, 1)
N_STUDENTS = 4

statuses = st.sampled_from(STATUSES)
# {(student idx, day offset): status}
attendance_maps = st.dictionaries(
    st.tuples(st.integers(0, N_STUDENTS - 1), st.integers(0, 5)),
    statuses,
    max_size=20,
)


def _setup(db, faculty_id, n=N_STUDENTS):
    tag = next(_counter)
    course = Course(code=f"FA{tag:06d}", title="Attendance Property", faculty_id=faculty_id)
    db.add(course)
    db.flush()
    students = []
    for i in range(n):
        user = User(
            email=f"fa{tag}x{i}@example.test",
            password_hash=hash_password("Passw0rd!demo"),
            role="student",
            full_name=f"Student {tag}-{i}",
        )
        db.add(user)
        db.flush()
        s = Student(user_id=user.id, roll_number=f"F{tag:06d}{i:03d}", program="BSSE")
        db.add(s)
        db.flush()
        db.add(Enrollment(student_id=s.id, course_id=course.id))
        students.append(s)
    db.flush()
    return course, students


def _store(db, course, students, records):
    for (sidx, offset), status in records.items():
        db.add(
            Attendance(
                student_id=students[sidx].id,
                course_id=course.id,
                attendance_date=BASE_DATE + timedelta(days=offset),
                status=status,
            )
        )
    db.flush()


def _summary(client, headers, course_id):
    resp = client.get(f"/api/v1/courses/{course_id}/attendance/summary", headers=headers)
    assert resp.status_code == 200, resp.text
    return resp.json()


# Feature: faculty-portal, Property 3: Attendance summary consistency
# **Validates: Requirements 4.2, 4.3, 4.4, 4.5**
@settings(**SETTINGS)
@given(records=attendance_maps)
def test_property_3_attendance_summary_consistency(
    client, db_session, users, auth_headers, records
):
    course, students = _setup(db_session, users["faculty"].faculty_row.id)
    _store(db_session, course, students, records)
    body = _summary(client, auth_headers(users["faculty"].email), course.id)

    assert body["course_id"] == course.id
    assert body["total_classes_held"] == len({offset for (_, offset) in records})
    by_id = {e["student_id"]: e for e in body["students"]}
    assert set(by_id) == {s.id for s in students}
    for idx, s in enumerate(students):
        mine = [st_ for (i, _), st_ in records.items() if i == idx]
        e = by_id[s.id]
        assert e["present_count"] == mine.count("present")
        assert e["absent_count"] == mine.count("absent")
        assert e["leave_count"] == mine.count("leave")
        assert e["total_classes"] == e["present_count"] + e["absent_count"] + e["leave_count"]
        assert Decimal(e["attendance_percentage"]) == attendance_percentage(
            e["present_count"], e["total_classes"]
        )
        if not mine:
            assert (e["present_count"], e["absent_count"], e["leave_count"], e["total_classes"]) == (0, 0, 0, 0)
            assert e["attendance_percentage"] == "0.00"


# Feature: faculty-portal, Property 4: Attendance dates list
# **Validates: Requirements 5.1, 5.2**
@settings(**SETTINGS)
@given(records=attendance_maps)
def test_property_4_attendance_dates_list(client, db_session, users, auth_headers, records):
    course, students = _setup(db_session, users["faculty"].faculty_row.id)
    _store(db_session, course, students, records)
    resp = client.get(
        f"/api/v1/courses/{course.id}/attendance/dates",
        headers=auth_headers(users["faculty"].email),
    )
    assert resp.status_code == 200, resp.text
    rows = resp.json()

    dates = [r["attendance_date"] for r in rows]
    expected_dates = sorted(
        {(BASE_DATE + timedelta(days=o)).isoformat() for (_, o) in records}, reverse=True
    )
    assert dates == expected_dates  # each distinct date once, newest first
    for status in STATUSES:
        assert sum(r[f"{status}_count"] for r in rows) == sum(
            1 for v in records.values() if v == status
        )
    for r in rows:
        offset = (date.fromisoformat(r["attendance_date"]) - BASE_DATE).days
        for status in STATUSES:
            assert r[f"{status}_count"] == sum(
                1 for (_, o), v in records.items() if o == offset and v == status
            )


# Feature: faculty-portal, Property 5: Attendance correction keeps one row and the last status
# **Validates: Requirements 6.1, 6.2, 6.4**
@settings(**SETTINGS)
@given(
    initial=attendance_maps,
    target=st.integers(0, N_STUDENTS - 1),
    day=st.integers(0, 5),
    sequence=st.lists(statuses, min_size=1, max_size=5),
)
def test_property_5_correction_keeps_one_row_and_last_status(
    client, db_session, users, auth_headers, initial, target, day, sequence
):
    course, students = _setup(db_session, users["faculty"].faculty_row.id)
    _store(db_session, course, students, initial)
    headers = auth_headers(users["faculty"].email)
    att_date = BASE_DATE + timedelta(days=day)

    def snapshot():
        return {
            (sid, d): s
            for sid, d, s in db_session.execute(
                select(Attendance.student_id, Attendance.attendance_date, Attendance.status).where(
                    Attendance.course_id == course.id
                )
            ).all()
        }

    before = snapshot()
    for status in sequence:
        resp = client.post(
            f"/api/v1/courses/{course.id}/attendance",
            json={
                "attendance_date": att_date.isoformat(),
                "records": [{"student_id": students[target].id, "status": status}],
            },
            headers=headers,
        )
        assert resp.status_code == 200, resp.text

    db_session.expire_all()
    after = snapshot()
    key = (students[target].id, att_date)
    rows = db_session.execute(
        select(Attendance).where(
            Attendance.course_id == course.id,
            Attendance.student_id == students[target].id,
            Attendance.attendance_date == att_date,
        )
    ).scalars().all()
    assert len(rows) == 1
    assert after[key] == sequence[-1]
    assert {k: v for k, v in after.items() if k != key} == {
        k: v for k, v in before.items() if k != key
    }

    body = _summary(client, headers, course.id)
    entry = next(e for e in body["students"] if e["student_id"] == students[target].id)
    stored = [v for (sid, _), v in after.items() if sid == students[target].id]
    assert entry["total_classes"] == len(stored)
    assert Decimal(entry["attendance_percentage"]) == attendance_percentage(
        stored.count("present"), len(stored)
    )
