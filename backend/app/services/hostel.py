"""Hostel business rules: bed status, room/bed CRUD, dashboard counts, application review."""

from fastapi import HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, aliased

from app.models.announcement import Announcement
from app.models.complaint import Complaint
from app.models.hostel_allocation import HostelAllocation
from app.models.hostel_application import HostelApplication
from app.models.hostel_bed import HostelBed
from app.models.hostel_room import HostelRoom
from app.models.student import Student
from app.models.user import User
from app.schemas.hostel import HostelDashboardOut


def bed_status(bed: HostelBed, has_active_allocation: bool) -> str:
    """occupied > unavailable > available. Single source of truth for Bed_Status."""
    if has_active_allocation:
        return "occupied"
    if bed.is_unavailable:
        return "unavailable"
    return "available"


def _active_bed_ids():
    return select(HostelAllocation.bed_id).where(HostelAllocation.active.is_(True))


def _count_beds(db: Session, state: str | None) -> int:
    """Count beds in a derived state (None = all beds), computed in SQL.

    Mirrors bed_status(): occupied beats unavailable beats available.
    """
    stmt = select(func.count(HostelBed.id))
    occupied = HostelBed.id.in_(_active_bed_ids())
    if state == "occupied":
        stmt = stmt.where(occupied)
    elif state == "unavailable":
        stmt = stmt.where(~occupied, HostelBed.is_unavailable.is_(True))
    elif state == "available":
        stmt = stmt.where(~occupied, HostelBed.is_unavailable.is_(False))
    return db.scalar(stmt) or 0


def count_available_beds(db: Session) -> int:
    """Beds whose derived status is 'available'."""
    return _count_beds(db, "available")


def _conflict(detail: str) -> HTTPException:
    return HTTPException(status_code=status.HTTP_409_CONFLICT, detail=detail)


def _room_occupancy(db: Session, room_id: int) -> int:
    return (
        db.scalar(
            select(func.count(HostelAllocation.id))
            .join(HostelBed, HostelBed.id == HostelAllocation.bed_id)
            .where(HostelBed.room_id == room_id, HostelAllocation.active.is_(True))
        )
        or 0
    )


def _room_bed_count(db: Session, room_id: int) -> int:
    return (
        db.scalar(select(func.count(HostelBed.id)).where(HostelBed.room_id == room_id))
        or 0
    )


def rooms_with_bed_status(
    db: Session,
    building: str | None = None,
    bed_status_filter: str | None = None,
) -> list[dict]:
    """Rooms ordered by building, room_number, id with derived bed status.

    Counts and occupancy always cover all beds of a room. The ``beds`` list is
    narrowed by ``bed_status_filter``, and rooms with no matching bed are
    dropped when that filter is supplied.
    """
    room_stmt = select(HostelRoom).order_by(
        HostelRoom.building, HostelRoom.room_number, HostelRoom.id
    )
    if building is not None:
        room_stmt = room_stmt.where(HostelRoom.building == building)
    rooms = list(db.scalars(room_stmt))
    if not rooms:
        return []

    bed_rows = db.execute(
        select(
            HostelBed,
            HostelAllocation.id,
            User.full_name,
            Student.roll_number,
        )
        .outerjoin(
            HostelAllocation,
            (HostelAllocation.bed_id == HostelBed.id)
            & HostelAllocation.active.is_(True),
        )
        .outerjoin(
            HostelApplication, HostelApplication.id == HostelAllocation.application_id
        )
        .outerjoin(Student, Student.id == HostelApplication.student_id)
        .outerjoin(User, User.id == Student.user_id)
        .where(HostelBed.room_id.in_([r.id for r in rooms]))
        .order_by(HostelBed.bed_label, HostelBed.id)
    ).all()

    beds_by_room: dict[int, list[dict]] = {r.id: [] for r in rooms}
    for bed, alloc_id, full_name, roll in bed_rows:
        st = bed_status(bed, alloc_id is not None)
        beds_by_room[bed.room_id].append(
            {
                "id": bed.id,
                "bed_label": bed.bed_label,
                "is_unavailable": bed.is_unavailable,
                "status": st,
                "resident_full_name": full_name if st == "occupied" else None,
                "resident_roll_number": roll if st == "occupied" else None,
            }
        )

    result: list[dict] = []
    for room in rooms:
        all_beds = beds_by_room[room.id]
        counts = {"available": 0, "occupied": 0, "unavailable": 0}
        for b in all_beds:
            counts[b["status"]] += 1
        shown = (
            all_beds
            if bed_status_filter is None
            else [b for b in all_beds if b["status"] == bed_status_filter]
        )
        if bed_status_filter is not None and not shown:
            continue
        result.append(
            {
                "id": room.id,
                "building": room.building,
                "room_number": room.room_number,
                "capacity": room.capacity,
                "occupancy": counts["occupied"],
                "available_beds_count": counts["available"],
                "occupied_beds_count": counts["occupied"],
                "unavailable_beds_count": counts["unavailable"],
                "beds": shown,
            }
        )
    return result


def create_room(
    db: Session, building: str, room_number: str, capacity: int
) -> HostelRoom:
    exists = db.scalar(
        select(HostelRoom.id).where(HostelRoom.room_number == room_number)
    )
    if exists is not None:
        raise _conflict("Room number already exists")
    room = HostelRoom(building=building, room_number=room_number, capacity=capacity)
    db.add(room)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise _conflict("Room number already exists")
    db.refresh(room)
    return room


def update_room(db: Session, room: HostelRoom, **fields) -> HostelRoom:
    new_number = fields.get("room_number")
    if new_number is not None and new_number != room.room_number:
        clash = db.scalar(
            select(HostelRoom.id).where(
                HostelRoom.room_number == new_number, HostelRoom.id != room.id
            )
        )
        if clash is not None:
            raise _conflict("Room number already exists")
    new_capacity = fields.get("capacity")
    if new_capacity is not None:
        floor = max(_room_bed_count(db, room.id), _room_occupancy(db, room.id))
        if new_capacity < floor:
            raise _conflict(
                "Capacity cannot be lower than the room's bed count or occupancy"
            )
    for name in ("building", "room_number", "capacity"):
        if fields.get(name) is not None:
            setattr(room, name, fields[name])
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise _conflict("Room number already exists")
    db.refresh(room)
    return room


def create_bed(db: Session, room: HostelRoom, bed_label: str) -> HostelBed:
    if _room_bed_count(db, room.id) >= room.capacity:
        raise _conflict("Room already has as many beds as its capacity")
    clash = db.scalar(
        select(HostelBed.id).where(
            HostelBed.room_id == room.id, HostelBed.bed_label == bed_label
        )
    )
    if clash is not None:
        raise _conflict("Bed label already exists in this room")
    bed = HostelBed(room_id=room.id, bed_label=bed_label, is_unavailable=False)
    db.add(bed)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise _conflict("Bed label already exists in this room")
    db.refresh(bed)
    return bed


def update_bed(db: Session, bed: HostelBed, **fields) -> HostelBed:
    new_label = fields.get("bed_label")
    if new_label is not None and new_label != bed.bed_label:
        clash = db.scalar(
            select(HostelBed.id).where(
                HostelBed.room_id == bed.room_id,
                HostelBed.bed_label == new_label,
                HostelBed.id != bed.id,
            )
        )
        if clash is not None:
            raise _conflict("Bed label already exists in this room")
    if fields.get("is_unavailable") is True:
        active = db.scalar(
            select(HostelAllocation.id).where(
                HostelAllocation.bed_id == bed.id, HostelAllocation.active.is_(True)
            )
        )
        if active is not None:
            raise _conflict("An occupied bed cannot be marked unavailable")
    for name in ("bed_label", "is_unavailable"):
        if fields.get(name) is not None:
            setattr(bed, name, fields[name])
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise _conflict("Bed label already exists in this room")
    db.refresh(bed)
    return bed


def _not_found(detail: str) -> HTTPException:
    return HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=detail)


def _allocation_select():
    """Allocation joined with bed, room, application, student and user."""
    return (
        select(
            HostelAllocation,
            HostelRoom.building,
            HostelRoom.room_number,
            HostelBed.bed_label,
            User.full_name,
            Student.roll_number,
        )
        .join(HostelBed, HostelBed.id == HostelAllocation.bed_id)
        .join(HostelRoom, HostelRoom.id == HostelBed.room_id)
        .join(
            HostelApplication, HostelApplication.id == HostelAllocation.application_id
        )
        .join(Student, Student.id == HostelApplication.student_id)
        .join(User, User.id == Student.user_id)
    )


def _allocation_dict(row) -> dict:
    allocation, building, room_number, bed_label, full_name, roll = row
    return {
        "id": allocation.id,
        "application_id": allocation.application_id,
        "bed_id": allocation.bed_id,
        "room_building": building,
        "room_number": room_number,
        "bed_label": bed_label,
        "student_full_name": full_name,
        "student_roll_number": roll,
        "active": allocation.active,
        "allocated_at": allocation.allocated_at,
    }


def get_allocation_out(db: Session, allocation_id: int) -> dict | None:
    row = db.execute(
        _allocation_select().where(HostelAllocation.id == allocation_id)
    ).first()
    return _allocation_dict(row) if row else None


def allocate_bed(db: Session, application_id: int, bed_id: int) -> dict:
    """Allocation_Service: validate and create an Allocation in one transaction.

    Locks the bed row, then its room row, then the application row (always in
    this order) with SELECT ... FOR UPDATE before checking any rule. The partial
    unique indexes on hostel_allocations are the final guard; a unique violation
    is rolled back and reported as 409. Any failure rolls back the transaction.
    """
    try:
        bed = db.scalar(
            select(HostelBed)
            .where(HostelBed.id == bed_id)
            .with_for_update()
            .execution_options(populate_existing=True)
        )
        if bed is None:
            raise _not_found("Bed not found")
        room = db.scalar(
            select(HostelRoom)
            .where(HostelRoom.id == bed.room_id)
            .with_for_update()
            .execution_options(populate_existing=True)
        )
        application = db.scalar(
            select(HostelApplication)
            .where(HostelApplication.id == application_id)
            .with_for_update()
            .execution_options(populate_existing=True)
        )
        if application is None:
            raise _not_found("Application not found")
        if room is None:
            raise _not_found("Room not found")

        if application.status != "approved":
            raise _conflict("Application is not approved")
        if db.scalar(
            select(HostelAllocation.id).where(
                HostelAllocation.application_id == application.id,
                HostelAllocation.active.is_(True),
            )
        ):
            raise _conflict("Application already has an active allocation")
        if db.scalar(
            select(HostelAllocation.id).where(
                HostelAllocation.bed_id == bed.id,
                HostelAllocation.active.is_(True),
            )
        ):
            raise _conflict("Bed is already occupied")
        if bed.is_unavailable:
            raise _conflict("Bed is unavailable")
        if _room_occupancy(db, room.id) >= room.capacity:
            raise _conflict("Room is at full capacity")

        allocation = HostelAllocation(
            application_id=application.id, bed_id=bed.id, active=True
        )
        db.add(allocation)
        db.flush()
        allocation_id = allocation.id
        db.commit()
    except IntegrityError:
        db.rollback()
        raise _conflict("Bed or application is already allocated")
    except Exception:
        db.rollback()
        raise
    result = get_allocation_out(db, allocation_id)
    assert result is not None
    return result


def release_allocation(db: Session, allocation_id: int) -> dict:
    """Set an active allocation inactive; the row is kept as history."""
    try:
        allocation = db.scalar(
            select(HostelAllocation)
            .where(HostelAllocation.id == allocation_id)
            .with_for_update()
            .execution_options(populate_existing=True)
        )
        if allocation is None:
            raise _not_found("Allocation not found")
        if not allocation.active:
            raise _conflict("Allocation has already been released")
        allocation.active = False
        db.commit()
    except Exception:
        db.rollback()
        raise
    result = get_allocation_out(db, allocation_id)
    assert result is not None
    return result


def list_allocations(db: Session, active: bool | None = None) -> list[dict]:
    """Allocations ordered by allocated_at desc, id desc; optional active filter."""
    stmt = _allocation_select().order_by(
        HostelAllocation.allocated_at.desc(), HostelAllocation.id.desc()
    )
    if active is not None:
        stmt = stmt.where(HostelAllocation.active.is_(active))
    return [_allocation_dict(row) for row in db.execute(stmt).all()]


def build_application_detail(db: Session, application_id: int) -> dict | None:
    """Application detail with its active allocation summary, or None if unknown."""
    row = db.execute(
        select(HostelApplication, User.full_name, Student.roll_number, Student.program)
        .join(Student, Student.id == HostelApplication.student_id)
        .join(User, User.id == Student.user_id)
        .where(HostelApplication.id == application_id)
    ).first()
    if row is None:
        return None
    application, full_name, roll, program = row
    alloc = db.execute(
        select(HostelRoom.building, HostelRoom.room_number, HostelBed.bed_label)
        .select_from(HostelAllocation)
        .join(HostelBed, HostelBed.id == HostelAllocation.bed_id)
        .join(HostelRoom, HostelRoom.id == HostelBed.room_id)
        .where(
            HostelAllocation.application_id == application.id,
            HostelAllocation.active.is_(True),
        )
    ).first()
    return {
        "id": application.id,
        "student_full_name": full_name,
        "student_roll_number": roll,
        "student_program": program,
        "status": application.status,
        "rejection_reason": application.rejection_reason,
        "submitted_at": application.submitted_at,
        "preferred_room_type": application.preferred_room_type,
        "special_requirements": application.special_requirements,
        "allocation": (
            {
                "room_building": alloc.building,
                "room_number": alloc.room_number,
                "bed_label": alloc.bed_label,
            }
            if alloc
            else None
        ),
    }


def build_hostel_dashboard(db: Session) -> HostelDashboardOut:
    """All counts are computed with SQL on every call (no caching)."""

    def _count(model, *conds) -> int:
        return db.scalar(select(func.count(model.id)).where(*conds)) or 0

    allocated_application_ids = select(HostelAllocation.application_id).where(
        HostelAllocation.active.is_(True)
    )
    return HostelDashboardOut(
        total_rooms=_count(HostelRoom),
        available_beds=_count_beds(db, "available"),
        pending_applications=_count(
            HostelApplication, HostelApplication.status == "pending"
        ),
        open_complaints=_count(Complaint, Complaint.status == "open"),
        total_beds=_count_beds(db, None),
        occupied_beds=_count_beds(db, "occupied"),
        unavailable_beds=_count_beds(db, "unavailable"),
        in_progress_complaints=_count(Complaint, Complaint.status == "in_progress"),
        approved_unallocated_applications=_count(
            HostelApplication,
            HostelApplication.status == "approved",
            HostelApplication.id.not_in(allocated_application_ids),
        ),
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


# --- Complaints -------------------------------------------------------------


def _unprocessable(detail: str) -> HTTPException:
    return HTTPException(
        status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=detail
    )


def _complaint_select():
    """Complaint joined with student, user, active allocation room/bed and assignee."""
    assignee = aliased(User)
    return (
        select(
            Complaint,
            User.full_name,
            Student.roll_number,
            HostelRoom.room_number,
            HostelBed.bed_label,
            assignee.id,
            assignee.full_name,
        )
        .join(Student, Student.id == Complaint.student_id)
        .join(User, User.id == Student.user_id)
        .outerjoin(HostelApplication, HostelApplication.student_id == Student.id)
        .outerjoin(
            HostelAllocation,
            (HostelAllocation.application_id == HostelApplication.id)
            & HostelAllocation.active.is_(True),
        )
        .outerjoin(HostelBed, HostelBed.id == HostelAllocation.bed_id)
        .outerjoin(HostelRoom, HostelRoom.id == HostelBed.room_id)
        .outerjoin(assignee, assignee.id == Complaint.assigned_to_user_id)
    )


def _complaint_dict(row) -> dict:
    complaint, full_name, roll, room_number, bed_label, a_id, a_name = row
    return {
        "id": complaint.id,
        "status": complaint.status,
        "description": complaint.description,
        "created_at": complaint.created_at,
        "student_full_name": full_name,
        "student_roll_number": roll,
        "room_number": room_number,
        "bed_label": bed_label,
        "assigned_to": (
            {"id": a_id, "full_name": a_name} if a_id is not None else None
        ),
        "resolved_at": complaint.resolved_at,
        "resolution_note": complaint.resolution_note,
    }


def get_complaint_out(db: Session, complaint_id: int) -> dict | None:
    row = db.execute(
        _complaint_select().where(Complaint.id == complaint_id)
    ).first()
    return _complaint_dict(row) if row else None


def list_complaints(db: Session, status_filter: str | None = None) -> list[dict]:
    """Complaints ordered by created_at desc, id desc; optional status filter."""
    stmt = _complaint_select().order_by(Complaint.created_at.desc(), Complaint.id.desc())
    if status_filter is not None:
        stmt = stmt.where(Complaint.status == status_filter)
    return [_complaint_dict(row) for row in db.execute(stmt).all()]


def assign_complaint(
    db: Session, complaint: Complaint, assignee_id: int | None
) -> Complaint:
    """Set or clear the assignee. The assignee must be an existing hostel_admin."""
    if assignee_id is not None:
        role = db.scalar(select(User.role).where(User.id == assignee_id))
        if role != "hostel_admin":
            raise _unprocessable("Assignee must be an existing hostel admin")
    complaint.assigned_to_user_id = assignee_id
    db.commit()
    db.refresh(complaint)
    return complaint


def update_complaint_status(
    db: Session,
    complaint: Complaint,
    new_status: str,
    resolution_note: str | None = None,
) -> Complaint:
    """open -> in_progress, open|in_progress -> resolved. resolved is final (409)."""
    if complaint.status == "resolved":
        raise _conflict("Complaint is already resolved")
    if new_status not in ("in_progress", "resolved") or new_status == complaint.status:
        raise _unprocessable("Invalid status transition")
    complaint.status = new_status
    if new_status == "resolved":
        complaint.resolved_at = func.now()
        complaint.resolution_note = resolution_note
    db.commit()
    db.refresh(complaint)
    return complaint


# --- Hostel announcements ---------------------------------------------------


def create_hostel_announcement(
    db: Session, posted_by_user_id: int, title: str, body: str
) -> Announcement:
    """course_id is NULL; the author id comes from the authenticated user."""
    announcement = Announcement(
        course_id=None, posted_by_user_id=posted_by_user_id, title=title, body=body
    )
    db.add(announcement)
    db.commit()
    db.refresh(announcement)
    return announcement


def list_hostel_announcements(db: Session) -> list[Announcement]:
    return list(
        db.scalars(
            select(Announcement)
            .where(Announcement.course_id.is_(None))
            .order_by(Announcement.created_at.desc(), Announcement.id.desc())
        )
    )
