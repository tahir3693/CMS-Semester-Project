from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.core.deps import get_assigned_course
from app.database import get_db
from app.models.course import Course
from app.schemas.marks import (
    CourseMarksOut,
    MarksPublishIn,
    MarksPublishOut,
    MarksUpsertIn,
    MarksUpsertOut,
)
from app.services import faculty_courses

router = APIRouter(tags=["marks"])


@router.get("/courses/{course_id}/marks", response_model=CourseMarksOut)
def get_course_marks(
    course: Course = Depends(get_assigned_course),
    db: Session = Depends(get_db),
) -> CourseMarksOut:
    return faculty_courses.list_course_marks(db, course)


@router.post("/courses/{course_id}/marks", response_model=MarksUpsertOut)
def save_course_marks(
    payload: MarksUpsertIn,
    course: Course = Depends(get_assigned_course),
    db: Session = Depends(get_db),
) -> MarksUpsertOut:
    return faculty_courses.save_marks(db, course, payload)


@router.patch("/courses/{course_id}/marks/publish", response_model=MarksPublishOut)
def publish_course_marks(
    payload: MarksPublishIn | None = None,
    course: Course = Depends(get_assigned_course),
    db: Session = Depends(get_db),
) -> MarksPublishOut:
    assessment_type = payload.assessment_type if payload else None
    return faculty_courses.publish_marks(db, course, assessment_type)
