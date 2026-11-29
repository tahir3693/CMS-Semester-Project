from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.deps import require_role
from app.database import get_db
from app.models.faculty import Faculty
from app.models.user import User
from app.schemas.auth import FacultyProfile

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
