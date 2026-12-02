"""Student Portal read services. Every query is scoped to the JWT-derived student."""

from decimal import Decimal

from sqlalchemy import case, func, select
from sqlalchemy.orm import Session

from app.models.complaint import Complaint
from app.models.course import Course
from app.models.enrollment import Enrollment
from app.models.faculty import Faculty
from app.models.hostel_allocation import HostelAllocation
from app.models.hostel_application import HostelApplication
from app.models.hostel_bed import HostelBed
from app.models.hostel_room import HostelRoom
from app.models.mark import Mark
from app.models.student import Student
from app.models.timetable_slot import TimetableSlot
from app.models.user import User
from app.schemas.students import (
    AnnouncementOut,
    ComplaintOut,
    CourseResultsOut,
    EnrolledCourseOut,
    HostelAllocationView,
    HostelApplicationView,
    HostelMeOut,
    PublishedResultOut,
    ResultsOut,
    TimetableSlotOut,
)
from app.services.dashboards import (
    enrolled_course_ids,
    select_latest_announcements,
    select_latest_application,
)
from app.services.grade import calculate_grade, course_percentage

DAYS_OF_WEEK = (
    "monday",
    "tuesday",
    "wednesday",
    "thursday",
    "friday",
    "saturday",
    "sunday",
)
ACTIVE_APPLICATION_STATUSES = ("pending", "approved")


def list_enrolled_courses(db: Session, student: Student) -> list[EnrolledCourseOut]:
    """Enrolled courses ordered by code. Exposes only the faculty full name."""
    stmt = (
        select(Course.id, Course.code, Course.title, User.full_name)
        .join(Enrollment, Enrollment.course_id == Course.id)
        .join(Faculty, Faculty.id == Course.faculty_id)
        .join(User, User.id == Faculty.user_id)
        .where(Enrollment.student_id == student.id)
        .order_by(Course.code, Course.id)
    )
    return [
        EnrolledCourseOut(id=cid, code=code, title=title, faculty_full_name=name)
        for cid, code, title, name in db.execute(stmt)
    ]


def list_timetable(db: Session, student: Student) -> list[TimetableSlotOut]:
    """Slots of enrolled courses ordered Monday..Sunday, start time, slot id."""
    course_ids = enrolled_course_ids(db, student.id)
    if not course_ids:
        return []
    day_order = case(
        {day: i for i, day in enumerate(DAYS_OF_WEEK)},
        value=func.lower(TimetableSlot.day_of_week),
        else_=len(DAYS_OF_WEEK),
    )
    stmt = (
        select(TimetableSlot, Course.code, Course.title)
        .join(Course, Course.id == TimetableSlot.course_id)
        .where(TimetableSlot.course_id.in_(course_ids))
        .order_by(day_order, TimetableSlot.start_time, TimetableSlot.id)
    )
    return [
        TimetableSlotOut(
            day_of_week=slot.day_of_week,
            start_time=slot.start_time,
            end_time=slot.end_time,
            course_code=code,
            course_title=title,
        )
        for slot, code, title in db.execute(stmt)
    ]


def build_results(db: Session, student: Student) -> ResultsOut:
    """Published marks grouped by course; unpublished marks never contribute."""
    stmt = (
        select(Mark, Course)
        .join(Course, Course.id == Mark.course_id)
        .join(
            Enrollment,
            (Enrollment.course_id == Course.id)
            & (Enrollment.student_id == Mark.student_id),
        )
        .where(Mark.student_id == student.id, Mark.is_published.is_(True))
        .order_by(Course.code, Course.id, Mark.published_at, Mark.id)
    )
    grouped: dict[int, tuple[Course, list[Mark]]] = {}
    for mark, course in db.execute(stmt):
        grouped.setdefault(course.id, (course, []))[1].append(mark)

    courses: list[CourseResultsOut] = []
    for course, marks in grouped.values():
        percentage = course_percentage((m.score, m.max_score) for m in marks)
        courses.append(
            CourseResultsOut(
                course_id=course.id,
                course_code=course.code,
                course_title=course.title,
                results=[
                    PublishedResultOut(
                        assessment_type=m.assessment_type,
                        score=m.score,
                        max_score=m.max_score,
                        published_at=m.published_at,
                    )
                    for m in marks
                ],
                total_score=sum((m.score for m in marks), Decimal(0)),
                total_max_score=sum((m.max_score for m in marks), Decimal(0)),
                percentage=percentage,
                grade=calculate_grade(percentage),
            )
        )
    return ResultsOut(courses=courses)


def list_announcements(
    db: Session, student: Student, limit: int | None = None
) -> list[AnnouncementOut]:
    course_ids = enrolled_course_ids(db, student.id)
    return [
        AnnouncementOut(
            id=a.id,
            title=a.title,
            body=a.body,
            created_at=a.created_at,
            course_code=code,
        )
        for a, code in select_latest_announcements(db, course_ids, limit)
    ]


def select_active_allocation(db: Session, student_id: int):
    """Active allocation (with room number and bed label) for the student, or None."""
    stmt = (
        select(HostelAllocation, HostelRoom.room_number, HostelBed.bed_label)
        .join(
            HostelApplication,
            HostelApplication.id == HostelAllocation.application_id,
        )
        .join(HostelBed, HostelBed.id == HostelAllocation.bed_id)
        .join(HostelRoom, HostelRoom.id == HostelBed.room_id)
        .where(
            HostelApplication.student_id == student_id,
            HostelAllocation.active.is_(True),
        )
        .order_by(HostelAllocation.allocated_at.desc(), HostelAllocation.id.desc())
        .limit(1)
    )
    return db.execute(stmt).first()


def build_hostel_view(db: Session, student: Student) -> HostelMeOut:
    application = select_latest_application(db, student.id)
    allocation_row = select_active_allocation(db, student.id)

    application_view = None
    if application is not None:
        application_view = HostelApplicationView(
            id=application.id,
            status=application.status,
            preferred_room_type=application.preferred_room_type,
            special_requirements=application.special_requirements,
            remarks=(
                application.rejection_reason
                if application.status == "rejected"
                else None
            ),
            submitted_at=application.submitted_at,
        )

    allocation_view = None
    if allocation_row is not None:
        allocation, room_number, bed_label = allocation_row
        allocation_view = HostelAllocationView(
            room_number=room_number,
            bed_label=bed_label,
            allocated_at=allocation.allocated_at,
        )

    return HostelMeOut(
        application=application_view,
        allocation=allocation_view,
        can_apply=application is None
        or application.status not in ACTIVE_APPLICATION_STATUSES,
    )


def list_complaints(db: Session, student: Student) -> list[ComplaintOut]:
    stmt = (
        select(Complaint)
        .where(Complaint.student_id == student.id)
        .order_by(Complaint.created_at.desc(), Complaint.id.desc())
    )
    return [ComplaintOut.model_validate(c) for c in db.scalars(stmt)]
