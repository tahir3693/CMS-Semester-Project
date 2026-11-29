from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.deps import require_role
from app.database import get_db
from app.models.hostel_application import HostelApplication
from app.models.student import Student
from app.models.user import User
from app.schemas.auth import HostelAdminProfile
from app.schemas.hostel import (
    HostelApplicationOut,
    HostelApplicationReviewIn,
    HostelDashboardOut,
)
from app.services import hostel as hostel_service

router = APIRouter(prefix="/hostel", tags=["hostel"])


def _application_out(
    application: HostelApplication, full_name: str, roll_number: str
) -> HostelApplicationOut:
    return HostelApplicationOut(
        id=application.id,
        student_full_name=full_name,
        student_roll_number=roll_number,
        status=application.status,
        rejection_reason=application.rejection_reason,
        submitted_at=application.submitted_at,
    )


@router.get("/me", response_model=HostelAdminProfile)
def get_my_profile(
    user: User = Depends(require_role("hostel_admin")),
) -> HostelAdminProfile:
    return HostelAdminProfile(
        user_id=user.id,
        full_name=user.full_name,
        email=user.email,
        role=user.role,
    )


@router.get("/dashboard", response_model=HostelDashboardOut)
def get_dashboard(
    user: User = Depends(require_role("hostel_admin")),
    db: Session = Depends(get_db),
) -> HostelDashboardOut:
    return hostel_service.build_hostel_dashboard(db)


@router.get("/applications", response_model=list[HostelApplicationOut])
def list_applications(
    status_filter: Literal["pending", "approved", "rejected"] | None = Query(
        default=None, alias="status"
    ),
    user: User = Depends(require_role("hostel_admin")),
    db: Session = Depends(get_db),
) -> list[HostelApplicationOut]:
    stmt = (
        select(HostelApplication, User.full_name, Student.roll_number)
        .join(Student, Student.id == HostelApplication.student_id)
        .join(User, User.id == Student.user_id)
        .order_by(HostelApplication.submitted_at.desc(), HostelApplication.id.desc())
    )
    if status_filter is not None:
        stmt = stmt.where(HostelApplication.status == status_filter)
    return [
        _application_out(app_row, name, roll)
        for app_row, name, roll in db.execute(stmt).all()
    ]


@router.patch("/applications/{application_id}", response_model=HostelApplicationOut)
def review_application(
    application_id: int,
    payload: HostelApplicationReviewIn,
    user: User = Depends(require_role("hostel_admin")),
    db: Session = Depends(get_db),
) -> HostelApplicationOut:
    application = db.get(HostelApplication, application_id)
    if application is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Application not found"
        )
    application = hostel_service.review_application(
        db, application, payload.status, payload.rejection_reason
    )
    student = db.get(Student, application.student_id)
    student_user = db.get(User, student.user_id)
    return _application_out(
        application, student_user.full_name, student.roll_number
    )
