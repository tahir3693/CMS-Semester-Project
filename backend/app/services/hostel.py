"""Hostel business rules: bed availability, dashboard counts, application review."""

from fastapi import HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models.complaint import Complaint
from app.models.hostel_allocation import HostelAllocation
from app.models.hostel_application import HostelApplication
from app.models.hostel_bed import HostelBed
from app.models.hostel_room import HostelRoom
from app.schemas.hostel import HostelDashboardOut


def count_available_beds(db: Session) -> int:
    """Beds with no active allocation (inactive allocations do not block a bed)."""
    active_bed_ids = select(HostelAllocation.bed_id).where(
        HostelAllocation.active.is_(True)
    )
    stmt = select(func.count(HostelBed.id)).where(HostelBed.id.not_in(active_bed_ids))
    return db.scalar(stmt) or 0


def build_hostel_dashboard(db: Session) -> HostelDashboardOut:
    total_rooms = db.scalar(select(func.count(HostelRoom.id))) or 0
    pending = (
        db.scalar(
            select(func.count(HostelApplication.id)).where(
                HostelApplication.status == "pending"
            )
        )
        or 0
    )
    open_complaints = (
        db.scalar(
            select(func.count(Complaint.id)).where(Complaint.status == "open")
        )
        or 0
    )
    return HostelDashboardOut(
        total_rooms=total_rooms,
        available_beds=count_available_beds(db),
        pending_applications=pending,
        open_complaints=open_complaints,
    )


def review_application(
    db: Session,
    application: HostelApplication,
    decision: str,
    reason: str | None,
) -> HostelApplication:
    """Approve or reject a pending application. Never touches hostel_allocations."""
    if application.status != "pending":
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Application has already been reviewed",
        )
    application.status = decision
    application.rejection_reason = reason if decision == "rejected" else None
    db.commit()
    db.refresh(application)
    return application
