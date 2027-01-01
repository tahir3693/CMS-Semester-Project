"""Feature: student-portal, Properties 4 and 5: enrolled courses and timetable.

**Validates: Requirements 4.1, 4.2, 4.3, 4.4, 4.6, 5.1, 5.2, 5.3, 5.4**
"""
import uuid
from datetime import time

from hypothesis import HealthCheck, given, settings, strategies as st

from app.core.security import hash_password
from app.models.course import Course
from app.models.enrollment import Enrollment
from app.models.faculty import Faculty
from app.models.timetable_slot import TimetableSlot
from app.models.user import User

DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]
COURSES_URL = "/api/v1/students/me/courses"
TIMETABLE_URL = "/api/v1/students/me/timetable"


def _make_faculty(db, name):
    user = User(
        email=f"fac.{uuid.uuid4().hex}@example.test",
        password_hash=hash_password("Passw0rd!demo"),
        role="faculty",
        full_name=name,
    )
    db.add(user)
    db.flush()
    fac = Faculty(user_id=user.id, department="Computer Science")
    db.add(fac)
    db.flush()
    return fac


def _make_course(db, faculty_id, code):
    course = Course(code=code, title=f"Title {code}", faculty_id=faculty_id)
    db.add(course)
    db.flush()
    return course


# course spec: (code suffix, faculty name index, enrolled by A, enrolled by B)
course_st = st.tuples(
    st.text(alphabet="ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789", min_size=4, max_size=4),
    st.integers(min_value=0, max_value=2),
    st.booleans(),
    st.booleans(),
)
courses_st = st.lists(course_st, min_size=0, max_size=6, unique_by=lambda c: c[0])

FAC_NAMES = ["Dr. Zara Iqbal", "Prof. Omar Farooq", "Dr. Hina Raza"]


@settings(max_examples=25, deadline=None, suppress_health_check=list(HealthCheck))
@given(specs=courses_st)
def test_property_4_enrolled_courses_exact_shaped_ordered(
    client, db_session, users, auth_headers, specs
):
    # Feature: student-portal, Property 4: Enrolled courses list is exact, shaped and ordered
    nested = db_session.begin_nested()
    try:
        a, b = users["student_a"].student, users["student_b"].student
        tag = uuid.uuid4().hex[:6].upper()
        faculty = [_make_faculty(db_session, n) for n in FAC_NAMES]

        expected = []
        for suffix, fi, in_a, in_b in specs:
            course = _make_course(db_session, faculty[fi].id, f"{tag}{suffix}")
            if in_a:
                db_session.add(Enrollment(student_id=a.id, course_id=course.id))
                expected.append(
                    {
                        "id": course.id,
                        "code": course.code,
                        "title": course.title,
                        "faculty_full_name": FAC_NAMES[fi],
                    }
                )
            if in_b:
                db_session.add(Enrollment(student_id=b.id, course_id=course.id))
        db_session.flush()
        expected.sort(key=lambda c: c["code"])

        resp = client.get(COURSES_URL, headers=auth_headers(users["student_a"].email))
        assert resp.status_code == 200, resp.text
        body = resp.json()
        assert body == expected
        for item in body:
            assert set(item) == {"id", "code", "title", "faculty_full_name"}
        assert "password_hash" not in resp.text
        assert "fac." not in resp.text
    finally:
        nested.rollback()


# slot spec: (course index, day index, start minutes, duration minutes)
slot_st = st.tuples(
    st.integers(min_value=0, max_value=3),
    st.integers(min_value=0, max_value=6),
    st.integers(min_value=0, max_value=22 * 60).map(lambda m: m - m % 30),
    st.sampled_from([30, 60, 90]),
)


@settings(max_examples=25, deadline=None, suppress_health_check=list(HealthCheck))
@given(
    enrolled_flags=st.lists(st.booleans(), min_size=4, max_size=4),
    slots=st.lists(slot_st, min_size=0, max_size=12),
)
def test_property_5_timetable_exact_shaped_ordered(
    client, db_session, users, auth_headers, enrolled_flags, slots
):
    # Feature: student-portal, Property 5: Timetable slots are exact, shaped and ordered
    nested = db_session.begin_nested()
    try:
        a = users["student_a"].student
        tag = uuid.uuid4().hex[:6].upper()
        faculty_id = users["faculty"].faculty_row.id

        courses = [_make_course(db_session, faculty_id, f"{tag}{i:03d}") for i in range(4)]
        for course, enrolled in zip(courses, enrolled_flags):
            if enrolled:
                db_session.add(Enrollment(student_id=a.id, course_id=course.id))
        db_session.flush()

        created = []  # (day_idx, start, id, expected dict) in creation (id) order
        for ci, di, start_min, dur in slots:
            start = time(start_min // 60, start_min % 60)
            end_min = start_min + dur
            end = time(min(end_min // 60, 23), end_min % 60 if end_min // 60 < 24 else 59)
            slot = TimetableSlot(
                course_id=courses[ci].id,
                day_of_week=DAYS[di],
                start_time=start,
                end_time=end,
            )
            db_session.add(slot)
            db_session.flush()
            if enrolled_flags[ci]:
                created.append(
                    (
                        di,
                        start,
                        slot.id,
                        {
                            "day_of_week": DAYS[di],
                            "start_time": start.isoformat(),
                            "end_time": end.isoformat(),
                            "room": None,
                            "course_code": courses[ci].code,
                            "course_title": courses[ci].title,
                        },
                    )
                )
        created.sort(key=lambda t: (t[0], t[1], t[2]))
        expected = [t[3] for t in created]

        resp = client.get(TIMETABLE_URL, headers=auth_headers(users["student_a"].email))
        assert resp.status_code == 200, resp.text
        body = resp.json()
        assert body == expected
        for item in body:
            assert set(item) == {
                "day_of_week", "start_time", "end_time", "room", "course_code", "course_title"
            }
    finally:
        nested.rollback()
