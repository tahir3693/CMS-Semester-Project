"""Read helpers for faculty course endpoints. Callers pass an already-authorized Course."""

from collections import defaultdict
from datetime import datetime, timezone

from fastapi import HTTPException, status
from sqlalchemy import case, func, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.models.attendance import Attendance
from app.models.course import Course
from app.models.enrollment import Enrollment
from app.models.mark import Mark
from app.models.student import Student
from app.models.user import User
from app.schemas.faculty_courses import (
    AttendanceDateOut,
    AttendanceSummaryOut,
    AttendanceSummaryStudent,
    ClassListEntry,
)
from app.schemas.marks import (
    CourseMarksOut,
    MarkRecordOut,
    MarksPublishOut,
    MarksUpsertIn,
    MarksUpsertOut,
    StudentMarkOut,
    StudentMarksOut,
)
from app.services.attendance import summarize
from app.services.marks import summarize_marks


def list_class(db: Session, course: Course) -> list[ClassListEntry]:
    rows = db.execute(
        select(
            Student.id,
            Student.roll_number,
            User.full_name,
            User.email,
            Student.program,
            Student.semester,
        )
        .join(Enrollment, Enrollment.student_id == Student.id)
        .join(User, User.id == Student.user_id)
        .where(Enrollment.course_id == course.id)
        .order_by(Student.roll_number, Student.id)
    ).all()
    return [
        ClassListEntry(
            student_id=r[0],
            roll_number=r[1],
            full_name=r[2],
            email=r[3],
            program=r[4],
            semester=r[5],
        )
        for r in rows
    ]


def attendance_summary(db: Session, course: Course) -> AttendanceSummaryOut:
    students = db.execute(
        select(Student.id, Student.roll_number, User.full_name)
        .join(Enrollment, Enrollment.student_id == Student.id)
        .join(User, User.id == Student.user_id)
        .where(Enrollment.course_id == course.id)
        .order_by(Student.roll_number, Student.id)
    ).all()

    by_student: dict[int, list[Attendance]] = defaultdict(list)
    for row in db.scalars(select(Attendance).where(Attendance.course_id == course.id)):
        by_student[row.student_id].append(row)

    held = db.scalar(
        select(func.count(func.distinct(Attendance.attendance_date))).where(
            Attendance.course_id == course.id
        )
    )

    entries = []
    for student_id, roll_number, full_name in students:
        counts = summarize(by_student.get(student_id, []))
        entries.append(
            AttendanceSummaryStudent(
                student_id=student_id,
                roll_number=roll_number,
                full_name=full_name,
                present_count=counts.present,
                absent_count=counts.absent,
                leave_count=counts.leave,
                total_classes=counts.total,
                attendance_percentage=counts.percentage,
            )
        )
    return AttendanceSummaryOut(
        course_id=course.id, total_classes_held=held or 0, students=entries
    )


def attendance_dates(db: Session, course: Course) -> list[AttendanceDateOut]:
    def _count(status: str):
        return func.coalesce(func.sum(case((Attendance.status == status, 1), else_=0)), 0)

    rows = db.execute(
        select(
            Attendance.attendance_date,
            _count("present"),
            _count("absent"),
            _count("leave"),
        )
        .where(Attendance.course_id == course.id)
        .group_by(Attendance.attendance_date)
        .order_by(Attendance.attendance_date.desc())
    ).all()
    return [
        AttendanceDateOut(
            attendance_date=r[0],
            present_count=int(r[1]),
            absent_count=int(r[2]),
            leave_count=int(r[3]),
        )
        for r in rows
    ]


def list_course_marks(db: Session, course: Course) -> CourseMarksOut:
    students = db.execute(
        select(Student.id, Student.roll_number, User.full_name)
        .join(Enrollment, Enrollment.student_id == Student.id)
        .join(User, User.id == Student.user_id)
        .where(Enrollment.course_id == course.id)
        .order_by(Student.roll_number, Student.id)
    ).all()

    by_student: dict[int, list[Mark]] = defaultdict(list)
    for mark in db.scalars(
        select(Mark).where(Mark.course_id == course.id).order_by(Mark.id)
    ):
        by_student[mark.student_id].append(mark)

    entries = []
    for student_id, roll_number, full_name in students:
        marks = by_student.get(student_id, [])
        summary = summarize_marks(marks)
        entries.append(
            StudentMarksOut(
                student_id=student_id,
                roll_number=roll_number,
                full_name=full_name,
                marks=[
                    StudentMarkOut(
                        assessment_type=m.assessment_type,
                        score=m.score,
                        max_score=m.max_score,
                        is_published=m.is_published,
                        published_at=m.published_at,
                    )
                    for m in marks
                ],
                total_score=summary.total_score,
                total_max_score=summary.total_max_score,
                percentage=summary.percentage,
                grade=summary.grade,
            )
        )
    return CourseMarksOut(course_id=course.id, students=entries)


def save_marks(db: Session, course: Course, payload: MarksUpsertIn) -> MarksUpsertOut:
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
        m.student_id: m
        for m in db.scalars(
            select(Mark).where(
                Mark.course_id == course.id,
                Mark.assessment_type == payload.assessment_type,
                Mark.student_id.in_(ids),
            )
        )
    }
    created = updated = 0
    saved: list[Mark] = []
    try:
        for rec in payload.records:
            row = existing.get(rec.student_id)
            if row is None:
                row = Mark(
                    student_id=rec.student_id,
                    course_id=course.id,
                    assessment_type=payload.assessment_type,
                    score=rec.score,
                    max_score=payload.max_score,
                    is_published=False,
                    published_at=None,
                )
                db.add(row)
                created += 1
            else:
                # is_published and published_at are deliberately left untouched.
                row.score = rec.score
                row.max_score = payload.max_score
                updated += 1
            saved.append(row)
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Marks conflict with a concurrent change; please retry",
        )

    return MarksUpsertOut(
        course_id=course.id,
        assessment_type=payload.assessment_type,
        created_count=created,
        updated_count=updated,
        records=[
            MarkRecordOut(
                student_id=m.student_id,
                score=m.score,
                max_score=m.max_score,
                is_published=m.is_published,
            )
            for m in saved
        ],
    )


def publish_marks(
    db: Session, course: Course, assessment_type: str | None = None
) -> MarksPublishOut:
    stmt = (
        update(Mark)
        .where(Mark.course_id == course.id, Mark.is_published.is_(False))
        .values(is_published=True, published_at=datetime.now(timezone.utc))
        .returning(Mark.id)
    )
    if assessment_type is not None:
        stmt = stmt.where(Mark.assessment_type == assessment_type)
    published = db.execute(stmt).all()
    db.commit()
    return MarksPublishOut(course_id=course.id, published_count=len(published))
