from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.deps import get_current_faculty, require_role
from app.database import get_db
from app.models.faculty import Faculty
from app.models.user import User
from app.schemas.auth import FacultyProfile
from app.schemas.dashboards import FacultyDashboardOut
from app.schemas.faculty_courses import FacultySlotOut
from app.services.dashboards import build_faculty_dashboard
from app.services.faculty_courses import list_teaching_timetable

router = APIRouter(prefix="/faculty", tags=["faculty"])


@router.get("/me", response_model=FacultyProfile)
def get_my_profile(
    user: User = Depends(require_role("faculty")),
    db: Session = Depends(get_db),
) -> FacultyProfile:
    faculty = db.scalar(select(Faculty).where(Faculty.user_id == user.id))
    if faculty is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Faculty profile not found",
        )
    return FacultyProfile(
        id=faculty.id,
        user_id=faculty.user_id,
        department=faculty.department,
        full_name=user.full_name,
        email=user.email,
    )


@router.get("/me/dashboard", response_model=FacultyDashboardOut)
def get_my_dashboard(
    faculty: Faculty = Depends(get_current_faculty),
    db: Session = Depends(get_db),
) -> FacultyDashboardOut:
    return build_faculty_dashboard(db, faculty)


@router.get("/me/timetable", response_model=list[FacultySlotOut])
def get_my_timetable(
    faculty: Faculty = Depends(get_current_faculty),
    db: Session = Depends(get_db),
) -> list[FacultySlotOut]:
    return list_teaching_timetable(db, faculty)
