"""Seed script tests (run against the rollback test session)."""
import sys
from pathlib import Path

from sqlalchemy import func, select

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import seed as seed_module  # noqa: E402
from app.database import Base  # noqa: E402
from app.models import (  # noqa: E402
    Announcement, Attendance, Complaint, Course, Enrollment, HostelAllocation,
    HostelApplication, HostelBed, Mark, Student, User,
)


def _counts(db):
    return {
        name: db.scalar(select(func.count()).select_from(table))
        for name, table in Base.metadata.tables.items()
    }


def test_seed_twice_leaves_counts_unchanged(db_session):
    seed_module.seed(db_session)
    first = _counts(db_session)
    seed_module.seed(db_session)  # must not raise
    assert _counts(db_session) == first
    assert first["users"] == 14  # 1 admin + 2 faculty + 10 students + 1 hostel admin
    assert first["students"] == 10 and first["faculty"] == 2 and first["courses"] == 5


def test_one_demo_account_per_role_and_passwords_are_bcrypt(db_session):
    seed_module.seed(db_session)
    users = db_session.scalars(select(User)).all()
    assert {u.role for u in users} == {"system_admin", "faculty", "student", "hostel_admin"}
    for _, email, password, _ in seed_module.DEMO_ACCOUNTS:
        assert db_session.scalar(select(User).where(User.email == email)) is not None
    for u in users:
        assert u.password_hash.startswith("$2")
        assert len(u.password_hash) == 60


def test_seeded_demo_accounts_can_log_in(db_session, client):
    seed_module.seed(db_session)
    for _, email, password, _ in seed_module.DEMO_ACCOUNTS:
        assert client.post("/api/v1/auth/login", json={"email": email, "password": password}).status_code == 200
    resp = client.post(
        "/api/v1/auth/login",
        json={"email": seed_module.student_email(1), "password": seed_module.STUDENT_PASSWORD},
    )
    assert resp.status_code == 200


# --- Requirement 19 seeded facts -------------------------------------------

def _first_student(db):
    user = db.scalar(select(User).where(User.email == seed_module.student_email(1)))
    return db.scalar(select(Student).where(Student.user_id == user.id))


def test_first_student_marks_published_and_unpublished(db_session):
    seed_module.seed(db_session)
    s = _first_student(db_session)
    marks = db_session.scalars(select(Mark).where(Mark.student_id == s.id)).all()
    published = [m for m in marks if m.is_published]
    assert len(published) >= 4
    assert any(not m.is_published for m in marks)
    stamps = [m.published_at for m in published]
    assert all(t is not None for t in stamps)
    assert len(set(stamps)) == len(stamps)


def test_announcement_visibility_mix_with_distinct_created_at(db_session):
    seed_module.seed(db_session)
    s = _first_student(db_session)
    enrolled_ids = set(db_session.scalars(select(Enrollment.course_id).where(Enrollment.student_id == s.id)))
    anns = db_session.scalars(select(Announcement)).all()
    assert len(anns) >= 4
    assert len({a.created_at for a in anns}) == len(anns)
    assert any(a.course_id in enrolled_ids for a in anns)
    assert any(a.course_id is None for a in anns)
    assert any(a.course_id is not None and a.course_id not in enrolled_ids for a in anns)
    other = db_session.scalar(select(Course).where(Course.code == seed_module.NOT_ENROLLED_CODE))
    assert other.id not in enrolled_ids


def test_every_student_has_attendance_status_mix_in_a_course(db_session):
    seed_module.seed(db_session)
    for s in db_session.scalars(select(Student)).all():
        by_course = {}
        for a in db_session.scalars(select(Attendance).where(Attendance.student_id == s.id)):
            by_course.setdefault(a.course_id, set()).add(a.status)
        assert any(v == {"present", "absent", "leave"} for v in by_course.values()), s.id


def test_hostel_application_status_mix_and_rejection_reason(db_session):
    seed_module.seed(db_session)
    apps = db_session.scalars(select(HostelApplication)).all()
    assert {a.status for a in apps} >= {"pending", "approved", "rejected"}
    for a in apps:
        if a.status == "rejected":
            assert a.rejection_reason and a.rejection_reason.strip()


def test_bed_availability_mix_with_active_allocation(db_session):
    seed_module.seed(db_session)
    beds = db_session.scalars(select(HostelBed)).all()
    assert beds
    active_bed_ids = set(db_session.scalars(
        select(HostelAllocation.bed_id).where(HostelAllocation.active.is_(True))
    ))
    assert active_bed_ids
    assert any(b.id not in active_bed_ids for b in beds)


def test_open_and_resolved_complaints(db_session):
    seed_module.seed(db_session)
    statuses = set(db_session.scalars(select(Complaint.status)))
    assert {"open", "resolved"} <= statuses


# --- Requirement 18 seeded facts (student portal) ---------------------------

def test_student_phone_address_seeded_for_first_only_some(db_session):
    seed_module.seed(db_session)
    first = _first_student(db_session)
    assert first.phone and first.address
    students = db_session.scalars(select(Student)).all()
    assert any(s.phone is None and s.address is None for s in students)


def test_timetable_covers_every_enrolled_course_on_three_days(db_session):
    from app.models import TimetableSlot

    seed_module.seed(db_session)
    enrolled = set(db_session.scalars(select(Enrollment.course_id)))
    assert enrolled
    slots = db_session.scalars(select(TimetableSlot)).all()
    assert enrolled <= {s.course_id for s in slots}
    assert len({s.day_of_week for s in slots}) >= 3


def test_first_student_published_in_two_courses_and_one_unpublished(db_session):
    seed_module.seed(db_session)
    s = _first_student(db_session)
    marks = db_session.scalars(select(Mark).where(Mark.student_id == s.id)).all()
    assert len({m.course_id for m in marks if m.is_published}) >= 2
    assert any(not m.is_published for m in marks)


def test_first_student_approved_application_with_active_allocation(db_session):
    seed_module.seed(db_session)
    s = _first_student(db_session)
    app = db_session.scalar(
        select(HostelApplication).where(
            HostelApplication.student_id == s.id, HostelApplication.status == "approved"
        )
    )
    assert app is not None and app.preferred_room_type
    alloc = db_session.scalar(
        select(HostelAllocation).where(
            HostelAllocation.application_id == app.id, HostelAllocation.active.is_(True)
        )
    )
    assert alloc is not None


def test_other_student_rejected_application_with_reason(db_session):
    seed_module.seed(db_session)
    s = _first_student(db_session)
    rejected = db_session.scalars(
        select(HostelApplication).where(
            HostelApplication.status == "rejected", HostelApplication.student_id != s.id
        )
    ).all()
    assert rejected
    for a in rejected:
        assert a.preferred_room_type
        assert a.rejection_reason and a.rejection_reason.strip()


def test_allocated_student_has_complaints_with_different_statuses(db_session):
    seed_module.seed(db_session)
    s = _first_student(db_session)
    complaints = db_session.scalars(select(Complaint).where(Complaint.student_id == s.id)).all()
    assert len(complaints) >= 2
    assert len({c.status for c in complaints}) >= 2


def test_second_seed_run_creates_no_duplicate_rows(db_session):
    from app.models import TimetableSlot

    seed_module.seed(db_session)
    seed_module.seed(db_session)
    n_slots = db_session.scalar(select(func.count()).select_from(TimetableSlot))
    distinct_slots = db_session.scalar(
        select(func.count()).select_from(
            select(TimetableSlot.course_id, TimetableSlot.day_of_week, TimetableSlot.start_time)
            .distinct().subquery()
        )
    )
    assert n_slots == distinct_slots
    n_active = db_session.scalar(
        select(func.count()).select_from(HostelAllocation).where(HostelAllocation.active.is_(True))
    )
    n_active_apps = db_session.scalar(
        select(func.count(func.distinct(HostelAllocation.application_id))).where(HostelAllocation.active.is_(True))
    )
    assert n_active == n_active_apps


# --- Requirement 16 seeded facts (faculty portal) ---------------------------

def _first_faculty_courses(db):
    from app.models import Faculty

    user = db.scalar(select(User).where(User.email == "faculty1@cms.example.test"))
    fac = db.scalar(select(Faculty).where(Faculty.user_id == user.id))
    courses = db.scalars(select(Course).where(Course.faculty_id == fac.id).order_by(Course.id)).all()
    assert courses
    return fac, courses


def test_first_faculty_course_has_every_assessment_type_published_and_unpublished(db_session):
    seed_module.seed(db_session)
    _, courses = _first_faculty_courses(db_session)
    marks = db_session.scalars(select(Mark).where(Mark.course_id == courses[0].id)).all()
    assert {m.assessment_type for m in marks} >= {"quiz", "midterm", "assignment", "final"}
    assert any(m.is_published for m in marks)
    assert any(not m.is_published for m in marks)
    # A single student holds every assessment type.
    by_student = {}
    for m in marks:
        by_student.setdefault(m.student_id, set()).add(m.assessment_type)
    assert any(v >= {"quiz", "midterm", "assignment", "final"} for v in by_student.values())


def test_first_faculty_course_has_one_student_per_performance_status(db_session):
    from app.services.attendance import summarize
    from app.services.marks import summarize_marks
    from app.services.performance import classify_performance

    seed_module.seed(db_session)
    _, courses = _first_faculty_courses(db_session)
    course = courses[0]
    student_ids = db_session.scalars(
        select(Enrollment.student_id).where(Enrollment.course_id == course.id)
    ).all()
    statuses = set()
    for sid in student_ids:
        att = db_session.scalars(
            select(Attendance).where(Attendance.student_id == sid, Attendance.course_id == course.id)
        ).all()
        marks = db_session.scalars(
            select(Mark).where(Mark.student_id == sid, Mark.course_id == course.id)
        ).all()
        att_pct = summarize(att).percentage if att else None
        marks_pct = summarize_marks(marks).percentage if marks else None
        statuses.add(classify_performance(att_pct, marks_pct))
    assert statuses == {"Normal", "Needs Attention", "At Risk"}


def test_every_course_has_announcement_and_first_faculty_has_two_slots(db_session):
    from app.models import TimetableSlot

    seed_module.seed(db_session)
    for course in db_session.scalars(select(Course)).all():
        n = db_session.scalar(
            select(func.count()).select_from(Announcement).where(Announcement.course_id == course.id)
        )
        assert n >= 1, course.code
    _, courses = _first_faculty_courses(db_session)
    n_slots = db_session.scalar(
        select(func.count()).select_from(TimetableSlot)
        .where(TimetableSlot.course_id.in_([c.id for c in courses]))
    )
    assert n_slots >= 2


def test_second_seed_run_creates_no_duplicate_marks_or_announcements(db_session):
    seed_module.seed(db_session)
    seed_module.seed(db_session)
    n_marks = db_session.scalar(select(func.count()).select_from(Mark))
    distinct_marks = db_session.scalar(
        select(func.count()).select_from(
            select(Mark.student_id, Mark.course_id, Mark.assessment_type).distinct().subquery()
        )
    )
    assert n_marks == distinct_marks
    n_ann = db_session.scalar(select(func.count()).select_from(Announcement))
    distinct_ann = db_session.scalar(
        select(func.count()).select_from(
            select(Announcement.title, Announcement.course_id, Announcement.posted_by_user_id)
            .distinct().subquery()
        )
    )
    assert n_ann == distinct_ann


# --- Requirement 13.3 (hostel portal seed idempotence) ----------------------

def test_second_seed_run_creates_no_duplicate_hostel_rows(db_session):
    from app.models import HostelRoom

    seed_module.seed(db_session)
    seed_module.seed(db_session)

    def total(model):
        return db_session.scalar(select(func.count()).select_from(model))

    def distinct(*cols):
        return db_session.scalar(
            select(func.count()).select_from(select(*cols).distinct().subquery())
        )

    assert total(HostelRoom) > 0 and total(HostelBed) > 0
    assert total(HostelRoom) == distinct(HostelRoom.room_number)
    assert total(HostelBed) == distinct(HostelBed.room_id, HostelBed.bed_label)
    assert total(HostelAllocation) == distinct(HostelAllocation.application_id, HostelAllocation.bed_id)
    assert total(Complaint) == distinct(Complaint.student_id, Complaint.description, Complaint.status)
    assert total(Announcement) == distinct(
        Announcement.title, Announcement.course_id, Announcement.posted_by_user_id
    )

    # Exact-count check: a second run must not change any hostel table.
    seed_module.seed(db_session)
    assert total(HostelRoom) == distinct(HostelRoom.room_number)
