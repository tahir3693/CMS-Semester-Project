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
    BedCreateIn,
    BedOut,
    AllocationCreateIn,
    AllocationOut,
    AllocationReleaseIn,
    BedPatchIn,
    HostelApplicationDetailOut,
    HostelApplicationOut,
    HostelApplicationReviewIn,
    HostelDashboardOut,
    RoomCreateIn,
    RoomOut,
    RoomPatchIn,
)
from app.models.complaint import Complaint
from app.schemas.hostel import (
    ComplaintOut,
    ComplaintPatchIn,
    HostelAnnouncementCreateIn,
    HostelAnnouncementOut,
)
from app.models.hostel_bed import HostelBed
from app.models.hostel_room import HostelRoom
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


@router.get(
    "/applications/{application_id}", response_model=HostelApplicationDetailOut
)
def get_application_detail(
    application_id: int,
    user: User = Depends(require_role("hostel_admin")),
    db: Session = Depends(get_db),
) -> dict:
    detail = hostel_service.build_application_detail(db, application_id)
    if detail is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Application not found"
        )
    return detail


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


# --- rooms and beds -----------------------------------------------------------------
def _get_room_out(db: Session, room_id: int) -> dict:
    for room in hostel_service.rooms_with_bed_status(db):
        if room["id"] == room_id:
            return room
    raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Room not found")


def _get_room_or_404(db: Session, room_id: int) -> HostelRoom:
    room = db.get(HostelRoom, room_id)
    if room is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Room not found"
        )
    return room


@router.post("/rooms", response_model=RoomOut, status_code=status.HTTP_201_CREATED)
def create_room(
    payload: RoomCreateIn,
    user: User = Depends(require_role("hostel_admin")),
    db: Session = Depends(get_db),
) -> dict:
    room = hostel_service.create_room(
        db, payload.building, payload.room_number, payload.capacity
    )
    return _get_room_out(db, room.id)


@router.get("/rooms", response_model=list[RoomOut])
def list_rooms(
    building: str | None = Query(default=None),
    bed_status: Literal["available", "occupied", "unavailable"] | None = Query(
        default=None
    ),
    user: User = Depends(require_role("hostel_admin")),
    db: Session = Depends(get_db),
) -> list[dict]:
    return hostel_service.rooms_with_bed_status(db, building, bed_status)


@router.get("/rooms/{room_id}", response_model=RoomOut)
def get_room(
    room_id: int,
    user: User = Depends(require_role("hostel_admin")),
    db: Session = Depends(get_db),
) -> dict:
    return _get_room_out(db, room_id)


@router.patch("/rooms/{room_id}", response_model=RoomOut)
def update_room(
    room_id: int,
    payload: RoomPatchIn,
    user: User = Depends(require_role("hostel_admin")),
    db: Session = Depends(get_db),
) -> dict:
    room = _get_room_or_404(db, room_id)
    hostel_service.update_room(db, room, **payload.model_dump(exclude_unset=True))
    return _get_room_out(db, room_id)


@router.post(
    "/rooms/{room_id}/beds", response_model=BedOut, status_code=status.HTTP_201_CREATED
)
def create_bed(
    room_id: int,
    payload: BedCreateIn,
    user: User = Depends(require_role("hostel_admin")),
    db: Session = Depends(get_db),
) -> dict:
    room = _get_room_or_404(db, room_id)
    bed = hostel_service.create_bed(db, room, payload.bed_label)
    return _get_bed_out(db, bed)


def _get_bed_out(db: Session, bed: HostelBed) -> dict:
    for room in hostel_service.rooms_with_bed_status(db):
        if room["id"] == bed.room_id:
            for item in room["beds"]:
                if item["id"] == bed.id:
                    return item
    raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Bed not found")


@router.patch("/beds/{bed_id}", response_model=BedOut)
def update_bed(
    bed_id: int,
    payload: BedPatchIn,
    user: User = Depends(require_role("hostel_admin")),
    db: Session = Depends(get_db),
) -> dict:
    bed = db.get(HostelBed, bed_id)
    if bed is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Bed not found"
        )
    bed = hostel_service.update_bed(db, bed, **payload.model_dump(exclude_unset=True))
    return _get_bed_out(db, bed)


# --- allocations --------------------------------------------------------------------
@router.post(
    "/allocations", response_model=AllocationOut, status_code=status.HTTP_201_CREATED
)
def create_allocation(
    payload: AllocationCreateIn,
    user: User = Depends(require_role("hostel_admin")),
    db: Session = Depends(get_db),
) -> dict:
    return hostel_service.allocate_bed(db, payload.application_id, payload.bed_id)


@router.get("/allocations", response_model=list[AllocationOut])
def list_allocations(
    active: bool | None = Query(default=None),
    user: User = Depends(require_role("hostel_admin")),
    db: Session = Depends(get_db),
) -> list[dict]:
    return hostel_service.list_allocations(db, active)


@router.patch("/allocations/{allocation_id}", response_model=AllocationOut)
def release_allocation(
    allocation_id: int,
    payload: AllocationReleaseIn,
    user: User = Depends(require_role("hostel_admin")),
    db: Session = Depends(get_db),
) -> dict:
    return hostel_service.release_allocation(db, allocation_id)


# --- complaints ---------------------------------------------------------------------
@router.get("/complaints", response_model=list[ComplaintOut])
def list_complaints(
    status_filter: Literal["open", "in_progress", "resolved"] | None = Query(
        default=None, alias="status"
    ),
    user: User = Depends(require_role("hostel_admin")),
    db: Session = Depends(get_db),
) -> list[dict]:
    return hostel_service.list_complaints(db, status_filter)


@router.patch("/complaints/{complaint_id}", response_model=ComplaintOut)
def update_complaint(
    complaint_id: int,
    payload: ComplaintPatchIn,
    user: User = Depends(require_role("hostel_admin")),
    db: Session = Depends(get_db),
) -> dict:
    complaint = db.get(Complaint, complaint_id)
    if complaint is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Complaint not found"
        )
    fields = payload.model_fields_set

    # Check the status change first so a rejected request changes nothing.
    # A resolved complaint is final: 409 for any status change.
    if "status" in fields:
        if complaint.status == "resolved":
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Complaint is already resolved",
            )
        if payload.status == complaint.status:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="Invalid status transition",
            )

    # Validates the assignee before writing; raises 422 for a non-admin assignee.
    if "assigned_to_user_id" in fields:
        hostel_service.assign_complaint(db, complaint, payload.assigned_to_user_id)

    if "status" in fields:
        hostel_service.update_complaint_status(
            db, complaint, payload.status, payload.resolution_note
        )
    elif "resolution_note" in fields:
        complaint.resolution_note = payload.resolution_note
        db.commit()

    return hostel_service.get_complaint_out(db, complaint_id)


# --- announcements ------------------------------------------------------------------
@router.post(
    "/announcements",
    response_model=HostelAnnouncementOut,
    status_code=status.HTTP_201_CREATED,
)
def create_announcement(
    payload: HostelAnnouncementCreateIn,
    user: User = Depends(require_role("hostel_admin")),
    db: Session = Depends(get_db),
):
    return hostel_service.create_hostel_announcement(
        db, user.id, payload.title, payload.body
    )


@router.get("/announcements", response_model=list[HostelAnnouncementOut])
def list_announcements(
    user: User = Depends(require_role("hostel_admin")),
    db: Session = Depends(get_db),
):
    return hostel_service.list_hostel_announcements(db)
