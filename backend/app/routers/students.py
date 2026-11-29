from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.core.deps import get_current_student, require_role
from app.database import get_db
from app.models.student import Student
from app.models.user import User
from app.schemas.auth import StudentProfile
from app.schemas.dashboards import StudentAttendanceOut, StudentDashboardOut
from app.services.dashboards import build_student_attendance, build_student_dashboard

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


@router.get("/me/dashboard", response_model=StudentDashboardOut)
def get_my_dashboard(
    _user: User = Depends(require_role("student")),
    student: Student = Depends(get_current_student),
    db: Session = Depends(get_db),
) -> StudentDashboardOut:
    return build_student_dashboard(db, student)


@router.get("/me/attendance", response_model=StudentAttendanceOut)
def get_my_attendance(
    _user: User = Depends(require_role("student")),
    student: Student = Depends(get_current_student),
    db: Session = Depends(get_db),
) -> StudentAttendanceOut:
    return build_student_attendance(db, student)
