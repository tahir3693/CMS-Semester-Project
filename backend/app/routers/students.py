from fastapi import APIRouter, Depends

from app.core.deps import get_current_student, require_role
from app.models.student import Student
from app.models.user import User
from app.schemas.auth import StudentProfile

router = APIRouter(prefix="/students", tags=["students"])


@router.get("/me", response_model=StudentProfile)
def get_my_profile(
    user: User = Depends(require_role("student")),
    student: Student = Depends(get_current_student),
) -> StudentProfile:
    """Own profile only; the student is derived from the JWT."""
    return StudentProfile(
        id=student.id,
        user_id=student.user_id,
        roll_number=student.roll_number,
        program=student.program,
        full_name=user.full_name,
        email=user.email,
    )
