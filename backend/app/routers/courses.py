from datetime import date as date_type

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.deps import get_assigned_course, get_current_faculty
from app.database import get_db
from app.models.attendance import Attendance
from app.models.course import Course
from app.models.enrollment import Enrollment
from app.models.faculty import Faculty
from app.models.student import Student
from app.models.user import User
from app.schemas.attendance import (
    AttendanceRecordIn,
    AttendanceRosterEntry,
    AttendanceRosterOut,
    AttendanceUpsertIn,
    AttendanceUpsertOut,
)
from app.schemas.faculty_courses import (
    AttendanceDateOut,
    AttendanceSummaryOut,
    ClassListEntry,
    PerformanceOut,
)
from app.services import faculty_courses
from app.services.performance import PerformanceStatus

router = APIRouter(tags=["courses"])


@router.get("/courses/{course_id}/students", response_model=list[ClassListEntry])
def get_course_students(
    course: Course = Depends(get_assigned_course),
    db: Session = Depends(get_db),
) -> list[ClassListEntry]:
    return faculty_courses.list_class(db, course)


@router.get("/courses/{course_id}/attendance/summary", response_model=AttendanceSummaryOut)
def get_course_attendance_summary(
    course: Course = Depends(get_assigned_course),
    db: Session = Depends(get_db),
) -> AttendanceSummaryOut:
    return faculty_courses.attendance_summary(db, course)


@router.get("/courses/{course_id}/attendance/dates", response_model=list[AttendanceDateOut])
def get_course_attendance_dates(
    course: Course = Depends(get_assigned_course),
    db: Session = Depends(get_db),
) -> list[AttendanceDateOut]:
    return faculty_courses.attendance_dates(db, course)


@router.get("/courses/{course_id}/performance", response_model=PerformanceOut)
def get_course_performance(
    status: PerformanceStatus | None = Query(default=None),
    course: Course = Depends(get_assigned_course),
    db: Session = Depends(get_db),
) -> PerformanceOut:
    return faculty_courses.course_performance(db, course, status)


@router.get("/faculty/me/courses")
def list_my_courses(
    faculty: Faculty = Depends(get_current_faculty),
    db: Session = Depends(get_db),
) -> list[dict]:
    courses = db.scalars(
        select(Course).where(Course.faculty_id == faculty.id).order_by(Course.code, Course.id)
    ).all()
    return [{"id": c.id, "code": c.code, "title": c.title} for c in courses]


@router.get("/courses/{course_id}/attendance", response_model=AttendanceRosterOut)
def get_course_attendance(
    date: date_type = Query(...),
    course: Course = Depends(get_assigned_course),
    db: Session = Depends(get_db),
) -> AttendanceRosterOut:
    rows = db.execute(
        select(Student.id, Student.roll_number, User.full_name, Attendance.status)
        .join(Enrollment, Enrollment.student_id == Student.id)
        .join(User, User.id == Student.user_id)
        .outerjoin(
            Attendance,
            (Attendance.student_id == Student.id)
            & (Attendance.course_id == course.id)
            & (Attendance.attendance_date == date),
        )
        .where(Enrollment.course_id == course.id)
        .order_by(Student.roll_number, Student.id)
    ).all()
    return AttendanceRosterOut(
        course_id=course.id,
        date=date,
        students=[
            AttendanceRosterEntry(
                student_id=r[0], roll_number=r[1], full_name=r[2], status=r[3]
            )
            for r in rows
        ],
    )


@router.post("/courses/{course_id}/attendance", response_model=AttendanceUpsertOut)
def save_course_attendance(
    payload: AttendanceUpsertIn,
    course: Course = Depends(get_assigned_course),
    db: Session = Depends(get_db),
) -> AttendanceUpsertOut:
    # Validate everything before any write.
    ids = [r.student_id for r in payload.records]
    if len(set(ids)) != len(ids):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Duplicate student_id in records",
        )
    enrolled = set(
        db.scalars(select(Enrollment.student_id).where(Enrollment.course_id == course.id))
    )
    if not set(ids) <= enrolled:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Student not enrolled in this course",
        )

    existing = {
        a.student_id: a
        for a in db.scalars(
            select(Attendance).where(
                Attendance.course_id == course.id,
                Attendance.attendance_date == payload.attendance_date,
                Attendance.student_id.in_(ids),
            )
        )
    }
    created = updated = 0
    for rec in payload.records:
        row = existing.get(rec.student_id)
        if row is None:
            db.add(
                Attendance(
                    student_id=rec.student_id,
                    course_id=course.id,
                    attendance_date=payload.attendance_date,
                    status=rec.status,
                )
            )
            created += 1
        else:
            row.status = rec.status
            updated += 1
    db.commit()

    return AttendanceUpsertOut(
        course_id=course.id,
        attendance_date=payload.attendance_date,
        created_count=created,
        updated_count=updated,
        records=[AttendanceRecordIn(student_id=r.student_id, status=r.status) for r in payload.records],
    )
