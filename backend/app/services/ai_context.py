"""Context_Builder: builds the Authorized_Context sent to the AI assistant.

The builders take the authenticated user (never a question), read only rows
that belong to that user, and return plain JSON-serializable dicts. Pure
``assemble_*`` functions do no I/O so they can be tested with generated data.
Contexts never include emails, password hashes, or tokens.
"""

from collections.abc import Iterable, Sequence
from datetime import date, datetime, time
from decimal import Decimal
from typing import Any

from fastapi import HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models.attendance import Attendance
from app.models.course import Course
from app.models.enrollment import Enrollment
from app.models.faculty import Faculty
from app.models.complaint import Complaint
from app.models.hostel_allocation import HostelAllocation
from app.models.hostel_application import HostelApplication
from app.models.hostel_bed import HostelBed
from app.models.hostel_room import HostelRoom
from app.models.mark import Mark
from app.models.student import Student
from app.models.user import User
from app.services.ai_calculations import attendance_advice
from app.services.attendance import summarize
from app.services.faculty_courses import list_teaching_timetable
from app.services.hostel import (
    _count_beds,
    build_hostel_dashboard,
    list_complaints as list_hostel_complaints,
)
from app.services.marks import summarize_marks
from app.services.performance import classify_performance
from app.services.students import (
    list_announcements,
    list_complaints,
    list_enrolled_courses,
    list_timetable,
)


def _dec(value: Decimal) -> str:
    """Serialize a Decimal as a fixed two-decimal string."""
    return f"{Decimal(value):.2f}"


_SNIPPET_LENGTH = 80
_STUDENT_ANNOUNCEMENT_LIMIT = 10
_STUDENT_COMPLAINT_LIMIT = 10
_HOSTEL_COMPLAINT_LIMIT = 15


def _time_12h(value: time) -> str:
    """12-hour clock text such as ``9:00 AM`` (no platform-specific strftime)."""
    hour = value.hour % 12 or 12
    return f"{hour}:{value.minute:02d} {'AM' if value.hour < 12 else 'PM'}"


def _snippet(text: str) -> str:
    text = " ".join(text.split())
    if len(text) <= _SNIPPET_LENGTH:
        return text
    return text[: _SNIPPET_LENGTH - 3].rstrip() + "..."


def _today_name(today: date | None) -> str:
    return (today or datetime.now().date()).strftime("%A")


def _timetable_entries(slots: Iterable[Any]) -> list[dict]:
    """Compact timetable rows in the order the service returned (Mon..Sun)."""
    entries = []
    for slot in slots:
        entry = {
            "course": slot.course_code,
            "day": slot.day_of_week.title(),
            "start": _time_12h(slot.start_time),
            "end": _time_12h(slot.end_time),
        }
        if slot.room:
            entry["room"] = slot.room
        entries.append(entry)
    return entries


# ---------------------------------------------------------------------------
# Student context
# ---------------------------------------------------------------------------


def assemble_student_context(
    student_name: str,
    roll_number: str,
    courses: Sequence[Any],
    attendance_rows: Iterable[Any],
    published_marks: Iterable[Any],
    latest_application: Any | None,
    active_allocation: dict | None,
    timetable: Iterable[Any] = (),
    announcements: Iterable[Any] = (),
    complaints: Iterable[Any] = (),
    today: date | None = None,
) -> dict:
    """Pure assembly of the student context.

    ``courses`` have ``id``, ``code``, ``title``. ``attendance_rows`` have
    ``course_id`` and ``status``. ``published_marks`` have ``course_id``,
    ``assessment_type``, ``score``, ``max_score`` and must already be
    published only. ``latest_application`` has ``status`` and
    ``rejection_reason``. ``active_allocation`` is a dict with ``building``,
    ``room_number``, ``bed_label`` or None. ``courses`` may also carry
    ``faculty_full_name`` (the instructor). ``timetable`` items have
    ``course_code``, ``day_of_week``, ``start_time``, ``end_time``, ``room``;
    ``announcements`` have ``title``, ``created_at``, ``course_code``;
    ``complaints`` have ``description``, ``status``, ``created_at``.
    """
    attendance_by_course: dict[int, list[Any]] = {}
    for row in attendance_rows:
        attendance_by_course.setdefault(row.course_id, []).append(row)
    marks_by_course: dict[int, list[Any]] = {}
    for mark in published_marks:
        marks_by_course.setdefault(mark.course_id, []).append(mark)

    course_entries = []
    for course in courses:
        counts = summarize(attendance_by_course.get(course.id, []))
        marks = marks_by_course.get(course.id, [])
        marks_summary = summarize_marks(marks)
        instructor = getattr(course, "faculty_full_name", None)
        course_entries.append(
            {
                "code": course.code,
                "title": course.title,
                **({"instructor": instructor} if instructor else {}),
                "attendance": {
                    "present": counts.present,
                    "absent": counts.absent,
                    "leave": counts.leave,
                    "total": counts.total,
                    "percentage": _dec(counts.percentage),
                },
                "attendance_advice": attendance_advice(counts.present, counts.total),
                "marks": [
                    {
                        "assessment_type": m.assessment_type,
                        "score": _dec(m.score),
                        "max_score": _dec(m.max_score),
                    }
                    for m in marks
                ],
                "marks_summary": {
                    "percentage": _dec(marks_summary.percentage),
                    "grade": marks_summary.grade,
                },
            }
        )

    announcement_entries = []
    for a in announcements:
        entry = {"title": a.title, "date": a.created_at.date().isoformat()}
        if getattr(a, "course_code", None):
            entry["course"] = a.course_code
        announcement_entries.append(entry)
    return {
        "role": "student",
        "today": _today_name(today),
        "student": {"name": student_name, "roll_number": roll_number},
        "courses": course_entries,
        "timetable": _timetable_entries(timetable),
        "announcements": announcement_entries,
        "complaints": [
            {
                "about": _snippet(c.description),
                "status": c.status,
                "date": c.created_at.date().isoformat(),
            }
            for c in complaints
        ],
        "hostel": {
            "application_status": (
                latest_application.status if latest_application is not None else None
            ),
            "rejection_reason": (
                latest_application.rejection_reason
                if latest_application is not None
                and latest_application.status == "rejected"
                else None
            ),
            "allocation": (
                {
                    "building": active_allocation["building"],
                    "room_number": active_allocation["room_number"],
                    "bed_label": active_allocation["bed_label"],
                }
                if active_allocation is not None
                else None
            ),
        },
    }


def build_student_context(db: Session, user: User) -> dict:
    """Fetch the student's own rows and assemble the context.

    The student is derived from ``user.id``; every query is scoped by that
    student's id and marks are limited to published ones.
    """
    student = db.scalar(select(Student).where(Student.user_id == user.id))
    if student is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Student profile not found",
        )

    # Same service functions as the student endpoints, scoped to this student.
    courses = list_enrolled_courses(db, student)
    course_ids = [c.id for c in courses]

    attendance_rows: list[Any] = []
    published_marks: list[Any] = []
    if course_ids:
        attendance_rows = list(
            db.execute(
                select(Attendance.course_id, Attendance.status)
                .where(
                    Attendance.student_id == student.id,
                    Attendance.course_id.in_(course_ids),
                )
                .order_by(
                    Attendance.course_id, Attendance.attendance_date, Attendance.id
                )
            )
        )
        published_marks = list(
            db.execute(
                select(
                    Mark.course_id,
                    Mark.assessment_type,
                    Mark.score,
                    Mark.max_score,
                )
                .where(
                    Mark.student_id == student.id,
                    Mark.course_id.in_(course_ids),
                    Mark.is_published.is_(True),
                )
                .order_by(Mark.course_id, Mark.assessment_type, Mark.id)
            )
        )

    latest_application = db.scalars(
        select(HostelApplication)
        .where(HostelApplication.student_id == student.id)
        .order_by(HostelApplication.submitted_at.desc(), HostelApplication.id.desc())
        .limit(1)
    ).first()

    allocation_row = db.execute(
        select(HostelRoom.building, HostelRoom.room_number, HostelBed.bed_label)
        .select_from(HostelAllocation)
        .join(
            HostelApplication,
            HostelApplication.id == HostelAllocation.application_id,
        )
        .join(HostelBed, HostelBed.id == HostelAllocation.bed_id)
        .join(HostelRoom, HostelRoom.id == HostelBed.room_id)
        .where(
            HostelApplication.student_id == student.id,
            HostelAllocation.active.is_(True),
        )
        .order_by(HostelAllocation.allocated_at.desc(), HostelAllocation.id.desc())
        .limit(1)
    ).first()
    active_allocation = (
        {
            "building": allocation_row.building,
            "room_number": allocation_row.room_number,
            "bed_label": allocation_row.bed_label,
        }
        if allocation_row is not None
        else None
    )

    return assemble_student_context(
        student_name=user.full_name,
        roll_number=student.roll_number,
        courses=courses,
        attendance_rows=attendance_rows,
        published_marks=published_marks,
        latest_application=latest_application,
        active_allocation=active_allocation,
        timetable=list_timetable(db, student),
        announcements=list_announcements(
            db, student, limit=_STUDENT_ANNOUNCEMENT_LIMIT
        ),
        complaints=list_complaints(db, student)[:_STUDENT_COMPLAINT_LIMIT],
    )


# ---------------------------------------------------------------------------
# Faculty context (task 4.2)
# ---------------------------------------------------------------------------


def assemble_faculty_context(
    courses: Sequence[Any],
    per_course_students: dict[int, Sequence[dict]],
    timetable: Iterable[Any] = (),
    today: date | None = None,
) -> dict:
    """Pure assembly of the faculty context.

    ``courses`` have ``id``, ``code``, ``title``. ``per_course_students`` maps
    a course id to student records, each a dict with ``name``,
    ``roll_number``, ``attendance_rows`` (objects with ``status``) and
    ``mark_rows`` (objects with ``score``, ``max_score``; published or not).
    A percentage is None when the student has no data of that kind.
    """
    course_entries = []
    for course in courses:
        students = []
        for rec in per_course_students.get(course.id, []):
            att_rows = list(rec["attendance_rows"])
            mark_rows = list(rec["mark_rows"])
            att_pct = summarize(att_rows).percentage if att_rows else None
            marks_pct = summarize_marks(mark_rows).percentage if mark_rows else None
            students.append(
                {
                    "name": rec["name"],
                    "roll_number": rec["roll_number"],
                    "attendance_percentage": (
                        _dec(att_pct) if att_pct is not None else None
                    ),
                    "marks_percentage": (
                        _dec(marks_pct) if marks_pct is not None else None
                    ),
                    "status": classify_performance(att_pct, marks_pct),
                }
            )
        course_entries.append(
            {
                "code": course.code,
                "title": course.title,
                "enrolled": len(students),
                "students": students,
            }
        )
    return {
        "role": "faculty",
        "today": _today_name(today),
        "courses": course_entries,
        "timetable": _timetable_entries(timetable),
    }


def build_faculty_context(db: Session, user: User) -> dict:
    """Fetch the faculty member's own courses and their students' data.

    The faculty is derived from ``user.id``. Courses are restricted by
    ``faculty_id``; enrollment, attendance and mark queries are filtered by
    those course ids. Marks include unpublished ones, as in the faculty
    ``course_performance`` view.
    """
    faculty = db.scalar(select(Faculty).where(Faculty.user_id == user.id))
    if faculty is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Faculty profile not found",
        )

    courses = list(
        db.execute(
            select(Course.id, Course.code, Course.title)
            .where(Course.faculty_id == faculty.id)
            .order_by(Course.code, Course.id)
        )
    )
    course_ids = [c.id for c in courses]
    timetable = list_teaching_timetable(db, faculty)
    if not course_ids:
        return assemble_faculty_context([], {}, timetable)

    enrolled = db.execute(
        select(
            Enrollment.course_id,
            Student.id.label("student_id"),
            Student.roll_number,
            User.full_name,
        )
        .join(Student, Student.id == Enrollment.student_id)
        .join(User, User.id == Student.user_id)
        .where(Enrollment.course_id.in_(course_ids))
        .order_by(Enrollment.course_id, Student.roll_number, Student.id)
    ).all()

    att_by_key: dict[tuple[int, int], list[Any]] = {}
    for row in db.execute(
        select(Attendance.course_id, Attendance.student_id, Attendance.status)
        .where(Attendance.course_id.in_(course_ids))
        .order_by(Attendance.course_id, Attendance.student_id, Attendance.id)
    ):
        att_by_key.setdefault((row.course_id, row.student_id), []).append(row)

    marks_by_key: dict[tuple[int, int], list[Any]] = {}
    for row in db.execute(
        select(Mark.course_id, Mark.student_id, Mark.score, Mark.max_score)
        .where(Mark.course_id.in_(course_ids))
        .order_by(Mark.course_id, Mark.student_id, Mark.id)
    ):
        marks_by_key.setdefault((row.course_id, row.student_id), []).append(row)

    per_course: dict[int, list[dict]] = {cid: [] for cid in course_ids}
    for e in enrolled:
        key = (e.course_id, e.student_id)
        per_course[e.course_id].append(
            {
                "name": e.full_name,
                "roll_number": e.roll_number,
                "attendance_rows": att_by_key.get(key, []),
                "mark_rows": marks_by_key.get(key, []),
            }
        )
    return assemble_faculty_context(courses, per_course, timetable)


# ---------------------------------------------------------------------------
# Hostel admin context (task 4.3)
# ---------------------------------------------------------------------------

_APPLICATION_STATUSES = ("pending", "approved", "rejected")
_COMPLAINT_STATUSES = ("open", "in_progress", "resolved")
_BED_STATUSES = ("available", "occupied", "unavailable")


def _counts_by_status(db: Session, column, statuses: Sequence[str]) -> dict[str, int]:
    """SQL GROUP BY count per status; every known status appears (0 if none)."""
    found = {
        row[0]: row[1]
        for row in db.execute(
            select(column, func.count()).group_by(column).order_by(column)
        )
    }
    return {name: int(found.get(name, 0)) for name in statuses}


def build_hostel_admin_context(db: Session) -> dict:
    """Hostel-wide aggregates plus the pending application list.

    No marks, attendance, or enrollment data and no emails. Pending applicants
    are ordered by ``submitted_at`` then ``id``.
    """
    pending_rows = db.execute(
        select(User.full_name, Student.roll_number, HostelApplication.submitted_at)
        .select_from(HostelApplication)
        .join(Student, Student.id == HostelApplication.student_id)
        .join(User, User.id == Student.user_id)
        .where(HostelApplication.status == "pending")
        .order_by(HostelApplication.submitted_at, HostelApplication.id)
    ).all()

    dashboard = build_hostel_dashboard(db)
    total_beds = dashboard.total_beds
    occupied_percent = (
        f"{Decimal(dashboard.occupied_beds) * 100 / Decimal(total_beds):.1f}"
        if total_beds
        else None
    )
    # The portal query can repeat a complaint (one row per application of the
    # student); keep one row per complaint, preferring the one with a room.
    unresolved: dict[int, dict] = {}
    for c in list_hostel_complaints(db):
        if c["status"] == "resolved":
            continue
        kept = unresolved.get(c["id"])
        if kept is None or (kept["room_number"] is None and c["room_number"]):
            unresolved[c["id"]] = c
    open_complaints = [
        {
            "about": _snippet(c["description"]),
            "status": c["status"],
            "student": c["student_full_name"],
            "room": c["room_number"],
        }
        for c in unresolved.values()
    ][:_HOSTEL_COMPLAINT_LIMIT]
    return {
        "role": "hostel_admin",
        "occupancy": {
            "rooms": dashboard.total_rooms,
            "beds": total_beds,
            "occupied": dashboard.occupied_beds,
            "available": dashboard.available_beds,
            "unavailable": dashboard.unavailable_beds,
            "occupied_percent": occupied_percent,
        },
        "approved_awaiting_room": dashboard.approved_unallocated_applications,
        "unresolved_complaints": open_complaints,
        "applications_by_status": _counts_by_status(
            db, HostelApplication.status, _APPLICATION_STATUSES
        ),
        "beds_by_status": {name: _count_beds(db, name) for name in _BED_STATUSES},
        "complaints_by_status": _counts_by_status(
            db, Complaint.status, _COMPLAINT_STATUSES
        ),
        "pending_applications": [
            {
                "name": row.full_name,
                "roll_number": row.roll_number,
                "submitted_at": row.submitted_at.isoformat(),
            }
            for row in pending_rows
        ],
    }


# ---------------------------------------------------------------------------
# Dispatcher (task 4.4)
# ---------------------------------------------------------------------------


def build_context(db: Session, user: User) -> dict:
    """Build the Authorized_Context for ``user`` based on ``user.role``.

    Takes no question: the context depends only on the authenticated user.
    Raises 403 for roles without an assistant context (e.g. system_admin).
    """
    role = user.role
    if role == "student":
        return build_student_context(db, user)
    if role == "faculty":
        return build_faculty_context(db, user)
    if role == "hostel_admin":
        return build_hostel_admin_context(db)
    raise HTTPException(
        status_code=status.HTTP_403_FORBIDDEN,
        detail="AI assistant is not available for this role",
    )
