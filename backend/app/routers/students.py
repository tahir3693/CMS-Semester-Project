from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from app.core.deps import get_current_student, require_role
from app.database import get_db
from app.models.student import Student
from app.models.user import User
from app.schemas.dashboards import StudentAttendanceOut, StudentDashboardOut
from app.schemas.students import (
    AnnouncementOut,
    ComplaintCreate,
    ComplaintOut,
    EnrolledCourseOut,
    HostelApplicationCreate,
    HostelApplicationView,
    HostelMeOut,
    ResultsOut,
    StudentProfileOut,
    StudentProfilePatch,
    TimetableSlotOut,
)
from app.services.dashboards import build_student_attendance, build_student_dashboard
from app.services.students import (
    build_hostel_view,
    build_results,
    create_complaint,
    create_hostel_application,
    list_announcements,
    list_complaints,
    list_enrolled_courses,
    list_timetable,
    update_contact_details,
)

router = APIRouter(prefix="/students", tags=["students"])


def _profile_out(user: User, student: Student) -> StudentProfileOut:
    return StudentProfileOut(
        id=student.id,
        user_id=student.user_id,
        roll_number=student.roll_number,
        program=student.program,
        full_name=user.full_name,
        email=user.email,
        phone=student.phone,
        address=student.address,
    )


@router.get("/me", response_model=StudentProfileOut)
def get_my_profile(
    user: User = Depends(require_role("student")),
    student: Student = Depends(get_current_student),
) -> StudentProfileOut:
    """Own profile only; the student is derived from the JWT."""
    return _profile_out(user, student)


@router.patch("/me", response_model=StudentProfileOut)
def update_my_profile(
    payload: StudentProfilePatch,
    user: User = Depends(require_role("student")),
    student: Student = Depends(get_current_student),
    db: Session = Depends(get_db),
) -> StudentProfileOut:
    """Update own phone/address only; no identifier is accepted."""
    student = update_contact_details(db, student, payload)
    return _profile_out(user, student)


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


@router.get("/me/courses", response_model=list[EnrolledCourseOut])
def get_my_courses(
    _user: User = Depends(require_role("student")),
    student: Student = Depends(get_current_student),
    db: Session = Depends(get_db),
) -> list[EnrolledCourseOut]:
    return list_enrolled_courses(db, student)


@router.get("/me/timetable", response_model=list[TimetableSlotOut])
def get_my_timetable(
    _user: User = Depends(require_role("student")),
    student: Student = Depends(get_current_student),
    db: Session = Depends(get_db),
) -> list[TimetableSlotOut]:
    return list_timetable(db, student)


@router.get("/me/results", response_model=ResultsOut)
def get_my_results(
    _user: User = Depends(require_role("student")),
    student: Student = Depends(get_current_student),
    db: Session = Depends(get_db),
) -> ResultsOut:
    return build_results(db, student)


@router.get("/me/announcements", response_model=list[AnnouncementOut])
def get_my_announcements(
    limit: int = Query(50, ge=1, le=100),
    _user: User = Depends(require_role("student")),
    student: Student = Depends(get_current_student),
    db: Session = Depends(get_db),
) -> list[AnnouncementOut]:
    return list_announcements(db, student, limit)


@router.get("/me/hostel", response_model=HostelMeOut)
def get_my_hostel(
    _user: User = Depends(require_role("student")),
    student: Student = Depends(get_current_student),
    db: Session = Depends(get_db),
) -> HostelMeOut:
    return build_hostel_view(db, student)


@router.get("/me/complaints", response_model=list[ComplaintOut])
def get_my_complaints(
    _user: User = Depends(require_role("student")),
    student: Student = Depends(get_current_student),
    db: Session = Depends(get_db),
) -> list[ComplaintOut]:
    return list_complaints(db, student)


@router.post(
    "/me/hostel/application",
    response_model=HostelApplicationView,
    status_code=status.HTTP_201_CREATED,
)
def submit_hostel_application(
    payload: HostelApplicationCreate,
    _user: User = Depends(require_role("student")),
    student: Student = Depends(get_current_student),
    db: Session = Depends(get_db),
) -> HostelApplicationView:
    """Create a pending application for the JWT student; 409 if one is active."""
    return create_hostel_application(db, student, payload)


@router.post(
    "/me/complaints",
    response_model=ComplaintOut,
    status_code=status.HTTP_201_CREATED,
)
def submit_complaint(
    payload: ComplaintCreate,
    _user: User = Depends(require_role("student")),
    student: Student = Depends(get_current_student),
    db: Session = Depends(get_db),
) -> ComplaintOut:
    """Create an open complaint; 409 without an active hostel allocation."""
    return create_complaint(db, student, payload)