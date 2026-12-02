"""Read-only dashboard aggregations. Every selection is done in SQL."""

from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.models.announcement import Announcement
from app.models.attendance import Attendance
from app.models.course import Course
from app.models.enrollment import Enrollment
from app.models.hostel_application import HostelApplication
from app.models.mark import Mark
from app.models.faculty import Faculty
from app.models.student import Student
from app.models.user import User
from app.schemas.dashboards import (
    AssignedCourseOut,
    CourseAttendanceSummary,
    FacultyDashboardOut,
    RecentAttendanceOut,
    HostelApplicationSummary,
    LatestAnnouncementOut,
    LatestResultOut,
    StudentAttendanceOut,
    StudentDashboardOut,
    StudentProfileSummary,
)
from app.services.attendance import attendance_percentage, summarize

LATEST_LIMIT = 3


def enrolled_course_ids(db: Session, student_id: int) -> list[int]:
    return list(
        db.scalars(select(Enrollment.course_id).where(Enrollment.student_id == student_id))
    )


def select_latest_results(db: Session, student_id: int, limit: int = LATEST_LIMIT):
    """Published marks, newest published_at first, ties by greatest id."""
    stmt = (
        select(Mark, Course)
        .join(Course, Course.id == Mark.course_id)
        .where(Mark.student_id == student_id, Mark.is_published.is_(True))
        .order_by(Mark.published_at.desc(), Mark.id.desc())
        .limit(limit)
    )
    return db.execute(stmt).all()


def select_latest_announcements(
    db: Session, course_ids: list[int], limit: int | None = LATEST_LIMIT
):
    """Announcements with no course or for an enrolled course, newest first.

    ``limit=None`` returns all visible announcements.
    """
    condition = Announcement.course_id.is_(None)
    if course_ids:
        condition = or_(condition, Announcement.course_id.in_(course_ids))
    stmt = (
        select(Announcement, Course.code)
        .outerjoin(Course, Course.id == Announcement.course_id)
        .where(condition)
        .order_by(Announcement.created_at.desc(), Announcement.id.desc())
    )
    if limit is not None:
        stmt = stmt.limit(limit)
    return db.execute(stmt).all()


def select_latest_application(db: Session, student_id: int) -> HostelApplication | None:
    """Greatest submitted_at, ties by greatest id."""
    stmt = (
        select(HostelApplication)
        .where(HostelApplication.student_id == student_id)
        .order_by(HostelApplication.submitted_at.desc(), HostelApplication.id.desc())
        .limit(1)
    )
    return db.scalars(stmt).first()


def _attendance_by_course(db: Session, student_id: int, course_ids: list[int]):
    """Return {course_id: {status: count}} using one grouped query."""
    counts: dict[int, dict[str, int]] = {cid: {} for cid in course_ids}
    if not course_ids:
        return counts
    stmt = (
        select(Attendance.course_id, Attendance.status, func.count())
        .where(Attendance.student_id == student_id, Attendance.course_id.in_(course_ids))
        .group_by(Attendance.course_id, Attendance.status)
    )
    for course_id, status, n in db.execute(stmt):
        counts[course_id][status] = n
    return counts


def build_student_attendance(db: Session, student: Student) -> StudentAttendanceOut:
    courses = db.execute(
        select(Course)
        .join(Enrollment, Enrollment.course_id == Course.id)
        .where(Enrollment.student_id == student.id)
        .order_by(Course.code, Course.id)
    ).scalars().all()
    counts = _attendance_by_course(db, student.id, [c.id for c in courses])

    summaries: list[CourseAttendanceSummary] = []
    sum_present = sum_total = 0
    for course in courses:
        c = counts[course.id]
        present, absent, leave = c.get("present", 0), c.get("absent", 0), c.get("leave", 0)
        total = present + absent + leave
        sum_present += present
        sum_total += total
        summaries.append(
            CourseAttendanceSummary(
                course_id=course.id,
                course_code=course.code,
                course_title=course.title,
                present_count=present,
                absent_count=absent,
                leave_count=leave,
                total_classes=total,
                attendance_percentage=attendance_percentage(present, total),
            )
        )
    return StudentAttendanceOut(
        overall_attendance_percentage=attendance_percentage(sum_present, sum_total),
        courses=summaries,
    )


def build_student_dashboard(db: Session, student: Student) -> StudentDashboardOut:
    user = db.get(User, student.user_id)
    course_ids = enrolled_course_ids(db, student.id)
    attendance = build_student_attendance(db, student)

    results = [
        LatestResultOut(
            course_code=course.code,
            course_title=course.title,
            assessment_type=mark.assessment_type,
            score=mark.score,
            max_score=mark.max_score,
        )
        for mark, course in select_latest_results(db, student.id)
    ]
    announcements = [
        LatestAnnouncementOut(
            title=a.title, body=a.body, created_at=a.created_at, course_code=code
        )
        for a, code in select_latest_announcements(db, course_ids)
    ]
    application = select_latest_application(db, student.id)

    return StudentDashboardOut(
        profile=StudentProfileSummary(
            full_name=user.full_name,
            email=user.email,
            roll_number=student.roll_number,
            program=student.program,
        ),
        enrolled_courses_count=len(course_ids),
        overall_attendance_percentage=attendance.overall_attendance_percentage,
        latest_results=results,
        latest_announcements=announcements,
        hostel_application=(
            HostelApplicationSummary(
                status=application.status, rejection_reason=application.rejection_reason
            )
            if application
            else None
        ),
    )


def select_assigned_courses(db: Session, faculty_id: int):
    """Courses assigned to the faculty member with enrollment row counts."""
    stmt = (
        select(Course, func.count(Enrollment.id))
        .outerjoin(Enrollment, Enrollment.course_id == Course.id)
        .where(Course.faculty_id == faculty_id)
        .group_by(Course.id)
        .order_by(Course.code, Course.id)
    )
    return db.execute(stmt).all()


def count_distinct_enrolled_students(db: Session, course_ids: list[int]) -> int:
    if not course_ids:
        return 0
    stmt = select(func.count(func.distinct(Enrollment.student_id))).where(
        Enrollment.course_id.in_(course_ids)
    )
    return db.scalar(stmt) or 0


def select_recent_attendance(db: Session, course_ids: list[int]):
    """Return {course_id: (latest_date, [rows on that date])} for courses with records."""
    if not course_ids:
        return {}
    latest = (
        select(Attendance.course_id, func.max(Attendance.attendance_date).label("d"))
        .where(Attendance.course_id.in_(course_ids))
        .group_by(Attendance.course_id)
        .subquery()
    )
    stmt = select(Attendance).join(
        latest,
        (Attendance.course_id == latest.c.course_id)
        & (Attendance.attendance_date == latest.c.d),
    )
    result: dict[int, tuple] = {}
    for row in db.scalars(stmt):
        entry = result.setdefault(row.course_id, (row.attendance_date, []))
        entry[1].append(row)
    return result


def build_faculty_dashboard(db: Session, faculty: Faculty) -> FacultyDashboardOut:
    rows = select_assigned_courses(db, faculty.id)
    course_ids = [course.id for course, _ in rows]
    recent = select_recent_attendance(db, course_ids)

    recent_out: list[RecentAttendanceOut] = []
    for course_id in course_ids:
        if course_id in recent:
            day, records = recent[course_id]
            counts = summarize(records)
            recent_out.append(
                RecentAttendanceOut(
                    course_id=course_id,
                    attendance_date=day,
                    present_count=counts.present,
                    absent_count=counts.absent,
                    leave_count=counts.leave,
                )
            )
        else:
            recent_out.append(RecentAttendanceOut(course_id=course_id))

    return FacultyDashboardOut(
        assigned_courses=[
            AssignedCourseOut(
                id=course.id,
                code=course.code,
                title=course.title,
                enrolled_students_count=n,
            )
            for course, n in rows
        ],
        total_enrolled_students=count_distinct_enrolled_students(db, course_ids),
        recent_attendance=recent_out,
    )
