"""Example tests for Authorized_Context content (spec ai-assistant, task 4.9).

Requirements: 4.2, 4.5, 4.6, 5.5, 5.6, 6.1, 6.2, 6.3.
"""
import json
from datetime import date

from sqlalchemy import text

from app.models.attendance import Attendance
from app.models.complaint import Complaint
from app.models.course import Course
from app.models.enrollment import Enrollment
from app.models.faculty import Faculty
from app.models.hostel_allocation import HostelAllocation
from app.models.hostel_application import HostelApplication
from app.models.hostel_bed import HostelBed
from app.models.hostel_room import HostelRoom
from app.models.mark import Mark
from app.models.user import User
from app.services.ai_context import (
    build_faculty_context,
    build_hostel_admin_context,
    build_student_context,
)
from tests.conftest import make_extra_student


def _course(db, faculty, code, title):
    course = Course(code=code, title=title, faculty_id=faculty.id)
    db.add(course)
    db.flush()
    return course


def _all_keys(obj):
    """Every dict key anywhere in a nested structure."""
    keys = set()
    if isinstance(obj, dict):
        for k, v in obj.items():
            keys.add(k)
            keys |= _all_keys(v)
    elif isinstance(obj, list):
        for v in obj:
            keys |= _all_keys(v)
    return keys


# ---------------------------------------------------------------------------
# Student
# ---------------------------------------------------------------------------


def test_student_context_name_roll_and_courses(db_session, users):
    student = users["student_a"].student
    faculty = users["faculty"].faculty_row
    c1 = _course(db_session, faculty, "ZZ201", "Algorithms")
    c2 = _course(db_session, faculty, "ZZ101", "Intro Programming")
    _course(db_session, faculty, "ZZ301", "Not Enrolled")
    db_session.add_all(
        [
            Enrollment(student_id=student.id, course_id=c1.id),
            Enrollment(student_id=student.id, course_id=c2.id),
        ]
    )
    db_session.add_all(
        [
            Attendance(student_id=student.id, course_id=c2.id,
                       attendance_date=date(2025, 1, d), status=s)
            for d, s in [(1, "present"), (2, "present"), (3, "present"), (4, "absent")]
        ]
    )
    db_session.add_all(
        [
            Mark(student_id=student.id, course_id=c2.id, assessment_type="quiz",
                 score=8, max_score=10, is_published=True),
            Mark(student_id=student.id, course_id=c2.id, assessment_type="midterm",
                 score=1, max_score=50, is_published=False),
        ]
    )
    db_session.flush()

    ctx = build_student_context(db_session, users["student_a"])

    assert ctx["role"] == "student"
    assert ctx["student"] == {"name": "Aisha Khan", "roll_number": "TEST-001"}
    assert [c["code"] for c in ctx["courses"]] == ["ZZ101", "ZZ201"]
    first = ctx["courses"][0]
    assert first["title"] == "Intro Programming"
    assert first["attendance"]["present"] == 3
    assert first["attendance"]["total"] == 4
    assert first["attendance"]["percentage"] == "75.00"
    assert first["attendance_advice"]["has_data"] is True
    # Only the published mark appears.
    assert [m["assessment_type"] for m in first["marks"]] == ["quiz"]
    # Course with no attendance reports no data.
    assert ctx["courses"][1]["attendance_advice"]["has_data"] is False
    json.dumps(ctx)  # JSON-serializable


def test_student_context_hostel_none(db_session, users):
    ctx = build_student_context(db_session, users["student_a"])
    assert ctx["hostel"] == {
        "application_status": None,
        "rejection_reason": None,
        "allocation": None,
    }


def test_student_context_hostel_pending(db_session, users):
    db_session.add(
        HostelApplication(student_id=users["student_a"].student.id, status="pending")
    )
    db_session.flush()

    hostel = build_student_context(db_session, users["student_a"])["hostel"]
    assert hostel["application_status"] == "pending"
    assert hostel["allocation"] is None


def test_student_context_hostel_approved_with_allocation(db_session, users):
    student = users["student_a"].student
    app_row = HostelApplication(student_id=student.id, status="approved")
    room = HostelRoom(room_number="ZZ-R1", capacity=2, building="North Block")
    db_session.add_all([app_row, room])
    db_session.flush()
    bed = HostelBed(room_id=room.id, bed_label="B1")
    db_session.add(bed)
    db_session.flush()
    db_session.add(HostelAllocation(application_id=app_row.id, bed_id=bed.id, active=True))
    db_session.flush()

    hostel = build_student_context(db_session, users["student_a"])["hostel"]
    assert hostel["application_status"] == "approved"
    assert hostel["allocation"] == {
        "building": "North Block",
        "room_number": "ZZ-R1",
        "bed_label": "B1",
    }


# ---------------------------------------------------------------------------
# Faculty
# ---------------------------------------------------------------------------


def test_faculty_context_has_no_email_or_hostel_keys(db_session, users):
    faculty = users["faculty"].faculty_row
    course = _course(db_session, faculty, "ZZ401", "Databases")
    student = users["student_a"].student
    db_session.add(Enrollment(student_id=student.id, course_id=course.id))
    db_session.add(HostelApplication(student_id=student.id, status="pending"))
    db_session.flush()

    ctx = build_faculty_context(db_session, users["faculty"])

    assert [c["code"] for c in ctx["courses"]] == ["ZZ401"]
    assert ctx["courses"][0]["students"][0]["roll_number"] == "TEST-001"
    keys = _all_keys(ctx)
    assert not [k for k in keys if "email" in k.lower() or "hostel" in k.lower()]
    assert "password_hash" not in keys
    dumped = json.dumps(ctx)
    assert "example.test" not in dumped


def test_faculty_without_courses_gets_empty_course_list(db_session):
    user = User(
        email="faculty.empty@example.test",
        password_hash="not-a-real-hash",
        role="faculty",
        full_name="Dr. No Courses",
    )
    db_session.add(user)
    db_session.flush()
    db_session.add(Faculty(user_id=user.id, department="Mathematics"))
    db_session.flush()

    ctx = build_faculty_context(db_session, user)
    assert ctx["role"] == "faculty"
    assert ctx["courses"] == []
    assert ctx["timetable"] == []


# ---------------------------------------------------------------------------
# Hostel admin
# ---------------------------------------------------------------------------


def _scalar(db, sql):
    return db.execute(text(sql)).scalar_one()


def test_hostel_admin_counts_match_direct_sql(db_session, users):
    s1 = users["student_a"].student
    s2 = users["student_b"].student
    s3 = make_extra_student(db_session)
    s4 = make_extra_student(db_session)
    app_pending = HostelApplication(student_id=s1.id, status="pending")
    app_approved = HostelApplication(student_id=s2.id, status="approved")
    app_rejected = HostelApplication(
        student_id=s3.id, status="rejected", rejection_reason="Full"
    )
    app_pending2 = HostelApplication(student_id=s4.id, status="pending")
    room = HostelRoom(room_number="ZZ-R2", capacity=3, building="South Block")
    db_session.add_all([app_pending, app_approved, app_rejected, app_pending2, room])
    db_session.flush()
    bed_occupied = HostelBed(room_id=room.id, bed_label="A")
    bed_free = HostelBed(room_id=room.id, bed_label="B")
    bed_off = HostelBed(room_id=room.id, bed_label="C", is_unavailable=True)
    db_session.add_all([bed_occupied, bed_free, bed_off])
    db_session.flush()
    db_session.add(
        HostelAllocation(application_id=app_approved.id, bed_id=bed_occupied.id, active=True)
    )
    db_session.add_all(
        [
            Complaint(student_id=s1.id, description="Leak", status="open"),
            Complaint(student_id=s2.id, description="Noise", status="in_progress"),
            Complaint(student_id=s3.id, description="Fan", status="resolved"),
            Complaint(student_id=s4.id, description="Light", status="open"),
        ]
    )
    db_session.flush()

    ctx = build_hostel_admin_context(db_session)

    for name in ("pending", "approved", "rejected"):
        expected = _scalar(
            db_session, f"SELECT count(*) FROM hostel_applications WHERE status = '{name}'"
        )
        assert ctx["applications_by_status"][name] == expected
    for name in ("open", "in_progress", "resolved"):
        expected = _scalar(
            db_session, f"SELECT count(*) FROM complaints WHERE status = '{name}'"
        )
        assert ctx["complaints_by_status"][name] == expected
    total_beds = _scalar(db_session, "SELECT count(*) FROM hostel_beds")
    assert sum(ctx["beds_by_status"].values()) == total_beds
    occupied = _scalar(
        db_session,
        "SELECT count(DISTINCT bed_id) FROM hostel_allocations WHERE active",
    )
    unavailable = _scalar(
        db_session,
        "SELECT count(*) FROM hostel_beds b WHERE b.is_unavailable AND NOT EXISTS "
        "(SELECT 1 FROM hostel_allocations a WHERE a.bed_id = b.id AND a.active)",
    )
    assert ctx["beds_by_status"]["occupied"] == occupied
    assert ctx["beds_by_status"]["unavailable"] == unavailable
    assert ctx["beds_by_status"]["available"] == total_beds - occupied - unavailable


def test_hostel_admin_pending_list_and_no_academic_keys(db_session, users):
    student = users["student_a"].student
    course = _course(db_session, users["faculty"].faculty_row, "ZZ501", "Networks")
    db_session.add(Enrollment(student_id=student.id, course_id=course.id))
    db_session.add(
        Attendance(student_id=student.id, course_id=course.id,
                   attendance_date=date(2025, 1, 1), status="present")
    )
    db_session.add(
        Mark(student_id=student.id, course_id=course.id, assessment_type="quiz",
             score=5, max_score=10, is_published=True)
    )
    db_session.add(HostelApplication(student_id=student.id, status="pending"))
    db_session.flush()

    ctx = build_hostel_admin_context(db_session)

    assert len(ctx["pending_applications"]) == 1
    entry = ctx["pending_applications"][0]
    assert entry["name"] == "Aisha Khan"
    assert entry["roll_number"] == "TEST-001"
    assert entry["submitted_at"]
    keys = {k.lower() for k in _all_keys(ctx)}
    forbidden = {"marks", "attendance", "courses", "enrollments", "grade", "email",
                 "password_hash", "score", "marks_percentage", "attendance_percentage"}
    assert not (keys & forbidden)
    assert "Networks" not in json.dumps(ctx)
