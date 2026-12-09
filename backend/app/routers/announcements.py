from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from app.core.deps import get_assigned_course, get_current_user
from app.database import get_db
from app.models.course import Course
from app.models.user import User
from app.schemas.announcements import CourseAnnouncementIn, CourseAnnouncementOut
from app.services import faculty_courses

router = APIRouter(tags=["announcements"])


@router.get(
    "/courses/{course_id}/announcements", response_model=list[CourseAnnouncementOut]
)
def list_announcements(
    course: Course = Depends(get_assigned_course),
    db: Session = Depends(get_db),
):
    return faculty_courses.list_course_announcements(db, course)


@router.post(
    "/courses/{course_id}/announcements",
    response_model=CourseAnnouncementOut,
    status_code=status.HTTP_201_CREATED,
)
def create_announcement(
    payload: CourseAnnouncementIn,
    course: Course = Depends(get_assigned_course),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return faculty_courses.create_course_announcement(db, course, user, payload)
