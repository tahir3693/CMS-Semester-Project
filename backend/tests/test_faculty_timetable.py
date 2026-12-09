"""Example tests for GET /api/v1/faculty/me/timetable.

Validates: Requirements 11.3, 11.4, 11.5, 15.11
"""
from datetime import time

from app.core.security import hash_password
from app.models.course import Course
from app.models.faculty import Faculty
from app.models.timetable_slot import TimetableSlot
from app.models.user import User
from conftest import TEST_PASSWORD

URL = "/api/v1/faculty/me/timetable"
FACULTY_EMAIL = "faculty.a@example.test"


def _course(db, code, faculty_id):
    c = Course(code=code, title=f"Title {code}", faculty_id=faculty_id)
    db.add(c)
    db.flush()
    return c


def _slot(db, course, day, start, end):
    s = TimetableSlot(course_id=course.id, day_of_week=day, start_time=start, end_time=end)
    db.add(s)
    db.flush()
    return s


def test_only_own_slots_ordered_by_weekday_then_start(
    client, db_session, users, auth_headers
):
    fid = users["faculty"].faculty_row.id
    other_user = User(
        email="tt.other@example.test",
        password_hash=hash_password(TEST_PASSWORD),
        role="faculty",
        full_name="Other Faculty",
    )
    db_session.add(other_user)
    db_session.flush()
    other = Faculty(user_id=other_user.id, department="Mathematics")
    db_session.add(other)
    db_session.flush()

    own1 = _course(db_session, "TT1", fid)
    own2 = _course(db_session, "TT2", fid)
    foreign = _course(db_session, "TT3", other.id)

    wed = _slot(db_session, own1, "Wednesday", time(9, 0), time(10, 0))
    mon_late = _slot(db_session, own2, "Monday", time(13, 0), time(14, 0))
    mon_early = _slot(db_session, own1, "Monday", time(8, 0), time(9, 0))
    fri = _slot(db_session, own2, "Friday", time(8, 0), time(9, 0))
    foreign_slot = _slot(db_session, foreign, "Monday", time(7, 0), time(8, 0))

    resp = client.get(URL, headers=auth_headers(FACULTY_EMAIL))
    assert resp.status_code == 200, resp.text
    body = resp.json()
    assert [s["slot_id"] for s in body] == [mon_early.id, mon_late.id, wed.id, fri.id]
    assert foreign_slot.id not in {s["slot_id"] for s in body}
    first = body[0]
    assert first["course_id"] == own1.id
    assert first["course_code"] == "TT1"
    assert first["course_title"] == "Title TT1"
    assert first["day_of_week"] == "Monday"
    assert first["start_time"].startswith("08:00")
    assert first["end_time"].startswith("09:00")


def test_empty_list_for_faculty_without_slots(client, db_session, users, auth_headers):
    _course(db_session, "TT9", users["faculty"].faculty_row.id)
    resp = client.get(URL, headers=auth_headers(FACULTY_EMAIL))
    assert resp.status_code == 200
    assert resp.json() == []
