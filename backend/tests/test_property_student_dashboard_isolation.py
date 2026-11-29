"""Feature: dashboards, Properties 2 and 6: student ownership and attendance isolation.

**Validates: Requirements 3.2, 4.5, 4.6**
"""
import uuid
from datetime import date, timedelta

from hypothesis import HealthCheck, given, settings, strategies as st

from app.models.attendance import Attendance
from app.models.course import Course
from app.models.enrollment import Enrollment
from app.services.attendance import attendance_percentage

STATUSES = ["present", "absent", "leave"]
BASE_DAY = date(2024, 1, 1)
ENDPOINTS = ["/api/v1/students/me/dashboard", "/api/v1/students/me/attendance"]


def _make_course(db, faculty_id, label):
    course = Course(
        code=f"{label}{uuid.uuid4().hex[:10]}".upper(),
        title=f"Course {label}",
        faculty_id=faculty_id,
    )
    db.add(course)
    db.flush()
    return course


def _enroll(db, student, course):
    db.add(Enrollment(student_id=student.id, course_id=course.id))
    db.flush()


def _add_attendance(db, student, course, records):
    """records: dict {day_offset: status}."""
    for offset, status in records.items():
        db.add(
            Attendance(
                student_id=student.id,
                course_id=course.id,
                attendance_date=BASE_DAY + timedelta(days=offset),
                status=status,
            )
        )
    db.flush()


# {day_offset: status} with unique day offsets per (student, course)
records_st = st.dictionaries(
    st.integers(min_value=0, max_value=30), st.sampled_from(STATUSES), max_size=8
)


@settings(max_examples=25, deadline=None, suppress_health_check=list(HealthCheck))
@given(
    caller=st.sampled_from(["student_a", "student_b"]),
    own_records=st.lists(records_st, min_size=1, max_size=3),
    other_records=st.lists(records_st, min_size=1, max_size=3),
    where=st.sampled_from(["query", "body", "header"]),
    endpoint=st.sampled_from(ENDPOINTS),
    junk_id=st.integers(min_value=-10, max_value=10_000),
)
def test_property_2_ownership_is_jwt_derived(
    client, db_session, users, auth_headers, caller, own_records, other_records,
    where, endpoint, junk_id,
):
    # Feature: dashboards, Property 2: Student ownership is JWT-derived regardless of supplied identifiers
    nested = db_session.begin_nested()
    try:
        other = "student_b" if caller == "student_a" else "student_a"
        me, them = users[caller], users[other]
        faculty_id = users["faculty"].faculty_row.id

        for recs in own_records:
            course = _make_course(db_session, faculty_id, "OWN")
            _enroll(db_session, me.student, course)
            _add_attendance(db_session, me.student, course, recs)
        for recs in other_records:
            course = _make_course(db_session, faculty_id, "OTH")
            _enroll(db_session, them.student, course)
            _add_attendance(db_session, them.student, course, recs)

        headers = auth_headers(me.email)
        baseline = client.get(endpoint, headers=headers)
        assert baseline.status_code == 200, baseline.text

        supplied = {
            "student_id": them.student.id,
            "id": junk_id,
            "user_id": them.id,
            "roll_number": them.student.roll_number,
        }
        kwargs, hdrs = {}, dict(headers)
        if where == "query":
            kwargs["params"] = supplied
        elif where == "body":
            kwargs["json"] = supplied
        else:
            hdrs["X-Student-Id"] = str(them.student.id)
        resp = client.request("GET", endpoint, headers=hdrs, **kwargs)

        assert resp.status_code == 200, resp.text
        assert resp.json() == baseline.json()
        assert them.email not in resp.text
        assert them.student.roll_number not in resp.text
        if endpoint.endswith("/dashboard"):
            assert resp.json()["profile"]["email"] == me.email
            assert resp.json()["enrolled_courses_count"] == len(own_records)
        else:
            assert len(resp.json()["courses"]) == len(own_records)
    finally:
        nested.rollback()


@settings(max_examples=25, deadline=None, suppress_health_check=list(HealthCheck))
@given(
    enrolled_records=st.lists(records_st, min_size=0, max_size=3),
    unenrolled_records=st.lists(records_st, min_size=0, max_size=2),
    other_student_records=st.lists(records_st, min_size=0, max_size=3),
)
def test_property_6_attendance_isolation(
    client, db_session, users, auth_headers,
    enrolled_records, unenrolled_records, other_student_records,
):
    # Feature: dashboards, Property 6: Student attendance isolation across students and courses
    nested = db_session.begin_nested()
    try:
        a, b = users["student_a"].student, users["student_b"].student
        faculty_id = users["faculty"].faculty_row.id

        enrolled = []
        for recs in enrolled_records:
            course = _make_course(db_session, faculty_id, "ENR")
            _enroll(db_session, a, course)
            _add_attendance(db_session, a, course, recs)
            enrolled.append((course, recs))
        # A has attendance rows for courses A is not enrolled in.
        for recs in unenrolled_records:
            course = _make_course(db_session, faculty_id, "NEN")
            _add_attendance(db_session, a, course, recs)
        # B's records, both in A's enrolled courses and in B-only courses.
        for i, recs in enumerate(other_student_records):
            if enrolled and i < len(enrolled):
                course = enrolled[i][0]
            else:
                course = _make_course(db_session, faculty_id, "BEE")
            _enroll(db_session, b, course)
            _add_attendance(db_session, b, course, recs)

        resp = client.get(
            "/api/v1/students/me/attendance", headers=auth_headers(users["student_a"].email)
        )
        assert resp.status_code == 200, resp.text
        body = resp.json()

        assert {c["course_id"] for c in body["courses"]} == {c.id for c, _ in enrolled}
        sum_present = sum_total = 0
        for item in body["courses"]:
            recs = next(r for c, r in enrolled if c.id == item["course_id"])
            present = sum(1 for s in recs.values() if s == "present")
            assert item["present_count"] == present
            assert item["absent_count"] == sum(1 for s in recs.values() if s == "absent")
            assert item["leave_count"] == sum(1 for s in recs.values() if s == "leave")
            assert item["total_classes"] == len(recs)
            sum_present += present
            sum_total += len(recs)
        assert body["overall_attendance_percentage"] == f"{attendance_percentage(sum_present, sum_total):.2f}"
    finally:
        nested.rollback()
