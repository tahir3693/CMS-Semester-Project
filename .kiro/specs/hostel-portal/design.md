# Design Document

## Overview

This design completes the Hostel Portal: room/bed inventory with derived bed status, an allocation service that safely assigns an approved applicant to a bed under concurrency, complaint lifecycle management, hostel announcements, and an extended dashboard. It builds directly on the existing `app/routers/hostel.py`, `app/services/hostel.py`, `app/schemas/hostel.py` and the `hostel_rooms` / `hostel_beds` / `hostel_applications` / `hostel_allocations` / `complaints` / `announcements` tables, following the same patterns already used for the student and faculty portals (router → service → SQLAlchemy models, Pydantic schemas with `extra="forbid"` on write models, one Alembic migration per spec).

No new diagram source exists in `docs/diagrams/` beyond `er-diagram.md`; this spec extends that ER diagram with the new columns and relationships (`hostel_rooms.building`, `hostel_beds.is_unavailable`, `complaints.assigned_to_user_id` / `resolved_at` / `resolution_note`, and the new partial unique index on `hostel_allocations.application_id`). No new sequence/activity diagrams are introduced; the allocation transaction is described below with a Mermaid sequence diagram added to this design instead of a new file under `docs/diagrams/`.

## Architecture

The feature follows the existing layered structure (`structure.md`):

- **`app/routers/hostel.py`** — adds endpoints for rooms, beds, allocations, complaints, announcements; all depend on `require_role("hostel_admin")` exactly like the existing `/hostel/me`, `/hostel/dashboard` and `/hostel/applications*` endpoints.
- **`app/services/hostel.py`** — adds the bed-status derivation function, room/bed CRUD rule checks, `allocate_bed` (the Allocation_Service, the one function that opens the locking transaction), `release_allocation`, complaint transition rules, and the extended dashboard builder. Kept as the single `Hostel_Service` module per the glossary.
- **`app/schemas/hostel.py`** — adds request/response Pydantic models for rooms, beds, allocations, complaints and announcements, following the `_Out` / `_Strict`-style conventions already used in `app/schemas/students.py`.
- **`app/models/`** — `hostel_room.py` gains `building`; `hostel_bed.py` gains `is_unavailable`; `complaint.py` gains `assigned_to_user_id`, `resolved_at`, `resolution_note`; `hostel_allocation.py` gains the partial unique index on `application_id`.
- **`backend/alembic/versions/0005_hostel_portal.py`** — one migration, `down_revision = "0004"`, adding exactly the columns/index in Requirement 2.
- **Frontend** — `frontend/src/pages/hostel/{Rooms,Allocation,Complaints,Announcements}.jsx` added alongside the existing `Dashboard.jsx` and `Applications.jsx`; routes registered in `App.jsx` under the existing `/hostel` route group; sidebar entries added to `SIDEBAR_ITEMS.hostel_admin` in `frontend/src/config/sidebarItems.js`.
- **`backend/seed.py`** — extended in place (it already imports and seeds `HostelRoom`, `HostelBed`, `HostelApplication`, `HostelAllocation`) to add a second building, an unavailable bed, an unallocated approved application, and one complaint per status.

```mermaid
graph TD
    Router["app/routers/hostel.py"] --> Service["app/services/hostel.py (Hostel_Service)"]
    Service --> Models["app/models/hostel_*.py, complaint.py, announcement.py"]
    Router --> Schemas["app/schemas/hostel.py"]
    Models --> DB[(PostgreSQL)]
    Frontend["frontend/src/pages/hostel/*.jsx"] -->|axios + JWT| Router
```

### Allocation transaction sequence

```mermaid
sequenceDiagram
    participant C as Hostel_Admin (client)
    participant R as POST /hostel/allocations
    participant S as allocate_bed (service)
    participant DB as PostgreSQL

    C->>R: application_id, bed_id
    R->>S: allocate_bed(db, application_id, bed_id)
    S->>DB: SELECT bed, room FOR UPDATE
    DB-->>S: locked bed + room rows
    S->>S: check application exists & approved & no active allocation
    S->>S: check bed exists, not unavailable, no active allocation
    S->>S: check room occupancy < capacity
    alt all rules pass
        S->>DB: INSERT hostel_allocations (active=true)
        DB-->>S: new row (or unique-violation)
        alt insert succeeds
            S->>DB: COMMIT
            S-->>R: Allocation
            R-->>C: 201 Allocation
        else unique violation (race)
            S->>DB: ROLLBACK
            S-->>R: 409
            R-->>C: 409
        end
    else any rule fails
        S->>DB: ROLLBACK
        S-->>R: 404/409
        R-->>C: 404/409
    end
```

## Components and Interfaces

### Models (`app/models/`)

**`HostelRoom`** (`hostel_room.py`) — add:
```python
building: Mapped[str] = mapped_column(String(50), nullable=False, server_default="Main")
```
`room_number` keeps its existing global `UniqueConstraint`; `capacity > 0` check is unchanged.

**`HostelBed`** (`hostel_bed.py`) — add:
```python
is_unavailable: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default=text("false"))
```
The existing `UniqueConstraint("room_id", "bed_label")` is unchanged.

**`Complaint`** (`complaint.py`) — add:
```python
assigned_to_user_id: Mapped[int | None] = mapped_column(
    ForeignKey("users.id", ondelete="SET NULL"), nullable=True
)
resolved_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
resolution_note: Mapped[str | None] = mapped_column(Text, nullable=True)
```

**`HostelAllocation`** (`hostel_allocation.py`) — add a second partial unique index alongside the existing bed one:
```python
Index(
    "uq_hostel_allocations_active_application_id",
    "application_id",
    unique=True,
    postgresql_where=text("active"),
)
```
This is the final DB-level guard for Requirement 7 criterion 13 (same application, two beds, concurrently), mirroring the existing bed index that guards criterion 12.

### Migration (`backend/alembic/versions/0005_hostel_portal.py`)

`revision = "0005"`, `down_revision = "0004"`. `upgrade()` adds the four columns (`hostel_rooms.building`, `hostel_beds.is_unavailable`, and the three `complaints` columns) with the server defaults from Requirement 2, then creates the two indexes (the new `uq_hostel_allocations_active_application_id` partial index, and the `complaints.assigned_to_user_id` foreign key is created inline with `op.add_column` + `sa.ForeignKey`, consistent with how `0004` added `students.semester` with a check constraint). `downgrade()` drops the index first, then the columns, in reverse order, matching the pattern in `0004_faculty_portal.py`.

### Service layer (`app/services/hostel.py`)

All functions take a `Session` and return ORM rows or raise `HTTPException`, matching `review_application`'s existing style (commit happens in the service, not the router).

```python
def bed_status(bed: HostelBed, has_active_allocation: bool) -> str:
    """occupied > unavailable > available. The single source of truth for
    Bed_Status, used by rooms, allocations and the dashboard."""

def rooms_with_bed_status(
    db: Session, building: str | None, bed_status_filter: str | None
) -> list[RoomWithBeds]:
    """One query joining hostel_rooms -> hostel_beds -> active hostel_allocations
    -> hostel_applications -> students -> users, annotated with Bed_Status,
    occupancy and the three bed-status counts per room."""

def create_room(db: Session, building: str, room_number: str, capacity: int) -> HostelRoom: ...
def update_room(db: Session, room: HostelRoom, **fields) -> HostelRoom: ...
    # 409 when room_number collides, or capacity would drop below
    # max(bed_count, Room_Occupancy).

def create_bed(db: Session, room: HostelRoom, bed_label: str) -> HostelBed: ...
    # 409 when len(room.beds) >= room.capacity, or bed_label collides in-room.
def update_bed(db: Session, bed: HostelBed, **fields) -> HostelBed: ...
    # 409 when setting is_unavailable=True while the bed has an Active_Allocation.

def allocate_bed(db: Session, application_id: int, bed_id: int) -> HostelAllocation: ...
    # The Allocation_Service. Locks bed+room with SELECT ... FOR UPDATE, checks
    # every rule in Requirement 7, inserts, commits; catches IntegrityError on
    # the unique indexes and maps it to 409 after rollback.

def release_allocation(db: Session, allocation: HostelAllocation) -> HostelAllocation: ...
    # 409 if already inactive; otherwise active = False, commit.

def list_complaints(db: Session, status_filter: str | None) -> list[ComplaintRow]: ...
def assign_complaint(db: Session, complaint: Complaint, assignee_id: int | None) -> Complaint: ...
def update_complaint_status(
    db: Session, complaint: Complaint, new_status: str, resolution_note: str | None
) -> Complaint: ...
    # open -> in_progress, open|in_progress -> resolved (sets resolved_at,
    # resolution_note); resolved -> * is 409; -> open or -> same status is
    # rejected by the schema (422).

def create_hostel_announcement(db: Session, posted_by_user_id: int, title: str, body: str) -> Announcement: ...

def build_hostel_dashboard(db: Session) -> HostelDashboardOut: ...
    # Extends the existing function: adds total_beds, occupied_beds,
    # unavailable_beds, in_progress_complaints, approved_unallocated_applications,
    # all computed with fresh SQL (no cached count), reusing bed_status().
```

`count_available_beds` is refactored to use `bed_status()` so unavailable beds are excluded from `available_beds` (the requirement 3-way split: `available` / `occupied` / `unavailable`), replacing the current two-way "active-allocation or not" logic.

### Router (`app/routers/hostel.py`)

New endpoints, all behind `require_role("hostel_admin")`:

| Method & path | Purpose | Status codes |
|---|---|---|
| `POST /hostel/rooms` | create room | 201, 409, 422 |
| `PATCH /hostel/rooms/{room_id}` | update room | 200, 404, 409, 422 |
| `GET /hostel/rooms` | list rooms + beds, filters `building`, `bed_status` | 200, 422 |
| `GET /hostel/rooms/{room_id}` | one room + beds | 200, 404 |
| `POST /hostel/rooms/{room_id}/beds` | create bed | 201, 404, 409, 422 |
| `PATCH /hostel/beds/{bed_id}` | update bed | 200, 404, 409, 422 |
| `GET /hostel/applications/{application_id}` | application detail | 200, 404 |
| `POST /hostel/allocations` | allocate bed | 201, 404, 409, 422 |
| `GET /hostel/allocations` | list allocations, filter `active` | 200, 422 |
| `PATCH /hostel/allocations/{allocation_id}` | release allocation | 200, 404, 409, 422 |
| `GET /hostel/complaints` | list complaints, filter `status` | 200, 422 |
| `PATCH /hostel/complaints/{complaint_id}` | assign / change status | 200, 404, 409, 422 |
| `POST /hostel/announcements` | create hostel announcement | 201, 422 |
| `GET /hostel/announcements` | list hostel announcements | 200 |

The existing `GET /hostel/dashboard`, `GET /hostel/applications`, `PATCH /hostel/applications/{id}` and `GET /hostel/me` are unchanged in signature; `build_hostel_dashboard` gains fields and `_application_out`/`HostelApplicationOut` stay as-is for the list, with a separate `HostelApplicationDetailOut` for the new detail endpoint.

### Schemas (`app/schemas/hostel.py`)

Write schemas use `ConfigDict(extra="forbid")` (matching `_Strict` in `students.py`); PATCH schemas require at least one field via a `model_validator(mode="after")`, matching `StudentProfilePatch._require_one_field`. Trimming of free-text fields (`building`, `room_number`, `bed_label`, `resolution_note`, `title`, `body`) uses a `field_validator(..., mode="before")` calling the same trim-or-reject pattern already used for `rejection_reason` and `special_requirements`.

```python
class RoomCreateIn(_Strict):
    building: str  # 1..50 after trim
    room_number: str  # 1..20 after trim
    capacity: int  # 1..20

class RoomPatchIn(_Strict):
    building: str | None = None
    room_number: str | None = None
    capacity: int | None = None
    # model_validator: at least one of the three fields supplied

class BedOut(BaseModel):
    id: int
    bed_label: str
    is_unavailable: bool
    status: Literal["available", "occupied", "unavailable"]
    resident_full_name: str | None = None
    resident_roll_number: str | None = None

class RoomOut(BaseModel):
    id: int
    building: str
    room_number: str
    capacity: int
    occupancy: int
    available_beds_count: int
    occupied_beds_count: int
    unavailable_beds_count: int
    beds: list[BedOut]

class BedCreateIn(_Strict):
    bed_label: str  # 1..20 after trim

class BedPatchIn(_Strict):
    is_unavailable: bool | None = None
    bed_label: str | None = None
    # model_validator: at least one field supplied

class HostelApplicationDetailOut(BaseModel):
    id: int
    student_full_name: str
    student_roll_number: str
    student_program: str
    status: str
    rejection_reason: str | None
    submitted_at: datetime
    preferred_room_type: str
    special_requirements: str | None
    allocation: AllocationSummaryOut | None  # room building/number, bed label

class AllocationCreateIn(_Strict):
    application_id: int
    bed_id: int

class AllocationOut(BaseModel):
    id: int
    application_id: int
    bed_id: int
    room_building: str
    room_number: str
    bed_label: str
    student_full_name: str
    student_roll_number: str
    active: bool
    allocated_at: datetime

class AllocationReleaseIn(_Strict):
    active: Literal[False]

class ComplaintAssigneeOut(BaseModel):
    id: int
    full_name: str

class ComplaintOut(BaseModel):
    id: int
    status: str
    description: str
    created_at: datetime
    student_full_name: str
    student_roll_number: str
    room_number: str | None
    bed_label: str | None
    assigned_to: ComplaintAssigneeOut | None
    resolved_at: datetime | None
    resolution_note: str | None

class ComplaintPatchIn(_Strict):
    status: Literal["in_progress", "resolved"] | None = None
    assigned_to_user_id: int | None = None
    resolution_note: str | None = None  # <=500 chars after trim
    # model_validator: at least one of status/assigned_to_user_id/resolution_note
    # present in model_fields_set (so assigned_to_user_id=None to clear the
    # assignee is distinguishable from "not supplied")

class HostelAnnouncementCreateIn(_Strict):
    title: str  # 1..200 after trim
    body: str  # 1..5000 after trim

class HostelAnnouncementOut(BaseModel):
    id: int
    title: str
    body: str
    created_at: datetime

class HostelDashboardOut(BaseModel):
    total_rooms: int
    available_beds: int
    pending_applications: int
    open_complaints: int
    total_beds: int
    occupied_beds: int
    unavailable_beds: int
    in_progress_complaints: int
    approved_unallocated_applications: int
```

`ComplaintPatchIn` distinguishes "clear the assignee" (`assigned_to_user_id: null`, present in the body) from "don't touch the assignee" (field omitted) using `model_fields_set`, the same technique `StudentProfilePatch` uses to require at least one field.

## Data Models

No new tables. Column and index additions (exact types/defaults in Requirement 2):

```mermaid
erDiagram
    hostel_rooms ||--o{ hostel_beds : has
    hostel_beds ||--o{ hostel_allocations : "allocated via"
    hostel_applications ||--o{ hostel_allocations : "allocated via"
    complaints }o--|| students : "filed by"
    complaints }o--o| users : "assigned to"
    announcements }o--|| users : "posted by"

    hostel_rooms {
        int id PK
        string building "NEW, default Main"
        string room_number UK
        int capacity
    }
    hostel_beds {
        int id PK
        int room_id FK
        string bed_label
        bool is_unavailable "NEW, default false"
    }
    hostel_allocations {
        int id PK
        int application_id FK "NEW partial-unique index where active"
        int bed_id FK "existing partial-unique index where active"
        bool active
        timestamptz allocated_at
    }
    complaints {
        int id PK
        int student_id FK
        string status
        text description
        timestamptz created_at
        int assigned_to_user_id FK "NEW, nullable, SET NULL on delete"
        timestamptz resolved_at "NEW, nullable"
        text resolution_note "NEW, nullable"
    }
```

Bed_Status is never stored; it is always derived at query time from `is_unavailable` and the presence of an active `hostel_allocations` row for that bed, per the design decisions.

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system-essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: Hostel-only access on every new endpoint

For all endpoints added by this spec (rooms, beds, allocations, complaints, announcements) and for all requests carrying a missing or invalid token, the response is 401 and no database row changes; for all such requests carrying a valid token for role `student`, `faculty` or `system_admin`, the response is 403 and no database row changes.

**Validates: Requirements 1.1, 1.2, 1.3**

### Property 2: Responses never expose unlisted fields

For all endpoints added by this spec and for all generated backing data, every object in the JSON response contains exactly the field names declared in that endpoint's output schema, and the response body never contains the substring `password_hash` or any stored password hash value.

**Validates: Requirements 1.4**

### Property 3: Creating a room always starts at zero occupancy

For all valid `building`, `room_number` and `capacity` combinations (within their length/range bounds) that do not collide with an existing room, creating a room returns status 201 with `bed_count` equal to 0 and the supplied fields echoed back.

**Validates: Requirements 3.1**

### Property 4: Duplicate room number is always rejected

For all pairs of create-or-update requests where the `room_number` matches an existing room's `room_number`, the second request is rejected with 409 and the database is left exactly as it was before that request.

**Validates: Requirements 3.2**

### Property 5: Partial room update changes only the supplied fields

For all rooms and for all non-empty subsets of `{building, room_number, capacity}` supplied in a PATCH (with valid values that do not violate the capacity floor or the unique room number), the fields not supplied keep their prior values and the fields supplied take the new values, and the response reflects the same.

**Validates: Requirements 3.3**

### Property 6: Capacity cannot drop below beds or occupancy

For all rooms with `b` beds and `o` active allocations (`o <= b`), a PATCH that sets `capacity` below `max(b, o)` is rejected with 409 and the room's stored fields are unchanged.

**Validates: Requirements 3.4, 3.5**

### Property 7: Creating a bed always starts available

For all rooms with fewer beds than their capacity and for all valid, non-colliding `bed_label` values, creating a bed returns 201 with `is_unavailable` false.

**Validates: Requirements 4.1**

### Property 8: A room never gains more beds than its capacity

For all rooms whose current bed count equals their capacity, a request to add another bed is rejected with 409 and the room's bed count is unchanged.

**Validates: Requirements 4.2**

### Property 9: Bed labels are unique within a room, not globally

For all rooms and for all bed labels already used within that room, creating another bed in the same room with the same label is rejected with 409, regardless of whether that label is used in a different room.

**Validates: Requirements 4.3**

### Property 10: Partial bed update changes only the supplied fields

For all beds and for all non-empty subsets of `{is_unavailable, bed_label}` supplied in a PATCH with valid values, the fields not supplied keep their prior values, the fields supplied take the new values, and the returned Bed_Status matches the bed's resulting state.

**Validates: Requirements 4.4**

### Property 11: An actively allocated bed cannot be marked unavailable

For all beds that have an Active_Allocation, a PATCH that sets `is_unavailable` to true is rejected with 409 and the bed's `is_unavailable` value is unchanged.

**Validates: Requirements 4.5**

### Property 12: Room list is always sorted by building, then room number, then id

For all sets of rooms with randomly generated `building` and `room_number` values, `GET /hostel/rooms` returns them ordered by `building` ascending, then `room_number` ascending, then `id` ascending.

**Validates: Requirements 5.1**

### Property 13: Room and bed counts always match derived Bed_Status

For all combinations of beds per room with random `is_unavailable` flags and random active/inactive allocations, each room's `available_beds_count`, `occupied_beds_count` and `unavailable_beds_count` equal the number of that room's beds whose derived Bed_Status is `available`, `occupied` and `unavailable` respectively, `occupancy` equals the number of beds with an Active_Allocation, and every occupied bed's entry includes the correct resident's full name and roll number.

**Validates: Requirements 5.2, 5.3, 5.4**

### Property 14: Filters narrow results to exactly the matching subset

For all generated sets of rooms/beds and for all values of the `bed_status` and `building` query parameters (used singly or together), `GET /hostel/rooms` returns exactly the rooms containing at least one bed matching every supplied filter, and within each returned room, exactly the beds that match the supplied `bed_status` filter. The same filter-narrowing property holds for `GET /hostel/allocations` with the `active` parameter and `GET /hostel/complaints` with the `status` parameter: the returned set always equals the subset of all rows whose corresponding field equals the supplied filter value.

**Validates: Requirements 5.5, 5.6, 8.2, 9.3**

### Property 15: Single-room view matches its list entry

For all existing rooms, the object returned by `GET /hostel/rooms/{room_id}` is identical to that room's entry in the unfiltered `GET /hostel/rooms` list.

**Validates: Requirements 5.8**

### Property 16: Application detail reports the correct allocation summary

For all applications, `GET /hostel/applications/{id}` returns the documented fields, and the `allocation` field is null when the application has no Active_Allocation and otherwise equals the room building, room number and bed label of its Active_Allocation.

**Validates: Requirements 6.1**

### Property 17: A valid allocation request always succeeds and is reported correctly

For all Approved_Applications with no Active_Allocation and all Beds that are not `is_unavailable`, have no Active_Allocation, and whose Room has `Room_Occupancy < capacity`, `POST /hostel/allocations` creates exactly one Allocation with `active` true and returns 201 with the documented fields (room building/number, bed label, student name/roll number, `allocated_at`).

**Validates: Requirements 7.2**

### Property 18: Every allocation precondition violation is rejected without side effects

For all allocation requests where at least one of the following holds — the application does not exist, the bed does not exist, the application's status is not `approved`, the application already has an Active_Allocation, the bed already has an Active_Allocation, the bed's `is_unavailable` is true, or the bed's room has `Room_Occupancy >= capacity` — the request is rejected (404 for a missing application or bed, 409 otherwise) and no `hostel_allocations` row is created or changed.

**Validates: Requirements 7.4, 7.5, 7.6, 7.7, 7.8, 7.9**

### Property 19: Concurrent allocations contending for the same resource yield exactly one winner

For all pairs of distinct Approved_Applications allocated concurrently to the same available Bed, exactly one request succeeds with 201 and the other fails with 409, and exactly one Active_Allocation exists for that Bed afterward. Symmetrically, for all pairs of distinct available Beds in the same or different rooms allocated concurrently to the same Approved_Application, exactly one request succeeds and exactly one Active_Allocation exists for that application afterward.

**Validates: Requirements 7.12, 7.13**

### Property 20: Occupancy and allocation invariants hold after any sequence of allocate/release operations

For all sequences of allocate and release operations applied to a randomly generated set of rooms, beds and approved applications, after every operation in the sequence: every room's `Room_Occupancy` is less than or equal to its `capacity`, every bed has at most one Active_Allocation, and every application has at most one Active_Allocation.

**Validates: Requirements 7.14**

### Property 21: Listing allocations is ordered and projected correctly

For all sets of allocations, `GET /hostel/allocations` returns them ordered by `allocated_at` descending then `id` descending, each with the fields from Property 17.

**Validates: Requirements 8.1**

### Property 22: Releasing an Active_Allocation updates its state and the bed's reported status

For all Active_Allocations, releasing it (PATCH with `active: false`) sets `active` to false while the row continues to exist, leaves the application's status unchanged, and the bed is thereafter reported as `available` when `is_unavailable` is false or `unavailable` when `is_unavailable` is true.

**Validates: Requirements 8.3, 8.4**

### Property 23: An already-released allocation cannot be released again

For all Allocations whose `active` is already false, a release request is rejected with 409 and the row is unchanged.

**Validates: Requirements 8.6**

### Property 24: Release then re-allocate creates a new row and keeps history

For all Allocations that are released and whose bed is then allocated to any Approved_Application with no Active_Allocation, the re-allocation creates a new `hostel_allocations` row with `active` true, and the original released row still exists with `active` false.

**Validates: Requirements 8.8**

### Property 25: Complaint list is ordered and projected correctly

For all sets of complaints with random student allocations and assignees, `GET /hostel/complaints` returns them ordered by `created_at` descending then `id` descending, and each entry's room number, bed label, assignee, `resolved_at` and `resolution_note` match the complaint's actual Active_Allocation and stored state (null where none exists).

**Validates: Requirements 9.1, 9.2**

### Property 26: Assigning a complaint changes only the assignee

For all complaints and for all valid assignee values (the id of an existing `hostel_admin` user, or null to clear), a PATCH that supplies only `assigned_to_user_id` updates the assignee to that value, returns 200, and leaves `status`, `resolved_at` and `resolution_note` unchanged.

**Validates: Requirements 9.5, 9.6**

### Property 27: An invalid assignee is always rejected without side effects

For all complaints and for all `assigned_to_user_id` values that do not identify an existing user or identify a user whose role is not `hostel_admin`, the PATCH is rejected with 422 and the complaint's assignee is unchanged.

**Validates: Requirements 9.7**

### Property 28: Complaint status transitions follow the fixed workflow

For all complaints in status `open` or `in_progress` and for all requested target statuses: a transition to `in_progress` from `open` succeeds (200); a transition to `resolved` from `open` or `in_progress` succeeds (200), sets `resolved_at` to the current time and stores the supplied `resolution_note`; any transition requested on a complaint whose current status is `resolved` is rejected with 409 and the complaint is unchanged; a request to set the status to `open` or to the complaint's current (non-resolved) status is rejected with 422 and the complaint is unchanged.

**Validates: Requirements 9.8, 9.9, 9.10, 9.11**

### Property 29: A complaint's status change is immediately visible to the student

For all complaints, after a Hostel_Admin changes its status, the owning student's `GET /api/v1/students/me/complaints` response reflects the new status.

**Validates: Requirements 9.14**

### Property 30: A valid hostel announcement is always created with a derived author and no course

For all valid `title` and `body` values (within their length bounds after trimming) and for any extra, unexpected fields included in the request body (such as a spoofed author id), `POST /hostel/announcements` creates an announcement with `course_id` null and `posted_by_user_id` equal to the authenticated Hostel_Admin's id, never a client-supplied value, and returns 201 with the trimmed `title` and `body`.

**Validates: Requirements 10.1, 10.5**

### Property 31: Hostel announcement list is ordered correctly and visible to students

For all sets of hostel announcements, `GET /hostel/announcements` returns them ordered by `created_at` descending then `id` descending, and every one of them also appears in every student's announcement list.

**Validates: Requirements 10.2, 10.3**

### Property 32: Invalid announcement text is always rejected without side effects

For all `title` or `body` values that are empty after trimming or exceed their maximum length, `POST /hostel/announcements` is rejected with 422 and no announcement is created.

**Validates: Requirements 10.4**

### Property 33: Approved-unallocated count matches applications with no active allocation

For all sets of applications and allocations, `approved_unallocated_applications` equals the number of applications whose status is `approved` and that have no Active_Allocation.

**Validates: Requirements 11.3**

### Property 34: Total beds always equals the sum of the three status counts

For all database states, `total_beds` returned by `GET /hostel/dashboard` equals `available_beds + occupied_beds + unavailable_beds`.

**Validates: Requirements 11.5**

### Property 35: Dashboard counts move by exactly one on allocate and release

For all valid allocation requests, the dashboard immediately after shows `available_beds` one less, `occupied_beds` one more, and `approved_unallocated_applications` one less than immediately before. For all valid release requests, the dashboard immediately after shows `occupied_beds` one less and either `available_beds` one more (when the bed's `is_unavailable` is false) or `unavailable_beds` one more (when it is true) than immediately before.

**Validates: Requirements 11.6, 11.7**

### Property 36: The dashboard never drifts from the database

For all sequences that include creating a bed, toggling a bed's `is_unavailable` flag, creating a room, reviewing an application, or changing a complaint's status, the dashboard counts returned immediately after the sequence equal counts computed by an independent, direct recomputation from the database rows.

**Validates: Requirements 11.8**

## Error Handling

- **401** — missing, malformed, badly signed or expired JWT (unchanged `get_current_user` behavior, reused as-is).
- **403** — authenticated as `student`, `faculty` or `system_admin` on any hostel endpoint (unchanged `require_role("hostel_admin")`).
- **404** — unknown `room_id`, `bed_id`, `application_id`, `allocation_id` or `complaint_id` path parameter. Routers call `db.get(...)` and raise `HTTPException(404)` before invoking the service, following the existing `review_application` pattern.
- **409** — business-rule conflicts: duplicate `room_number`, duplicate in-room `bed_label`, room at bed capacity, capacity below bed count/occupancy, marking an occupied bed unavailable, allocation rule violations (not approved, already allocated, bed unavailable, bed occupied, room full), unique-index race losses, releasing an already-released allocation, reviewing a non-pending application, changing a resolved complaint's status. All 409s are raised from the service layer after confirming no partial write occurred (the service either does all its writes and commits, or raises before any `db.add`/`db.commit`).
- **422** — Pydantic validation (length/range bounds, `extra="forbid"` rejecting unknown fields, `model_validator` checks such as "at least one field", illegal status values like `pending` on review or `open`/same-status on complaints, `active: true` on release) and the invalid-assignee check (user not found or not `hostel_admin`) which needs a DB lookup and is therefore implemented as a service-level 422 raised from the router before any write, not a pure Pydantic field validator. The global `RequestValidationError` handler in `app/main.py` already strips `input`/`ctx` from error bodies so no stack trace or request body is echoed back.
- **Concurrency / IntegrityError** — `allocate_bed` wraps its insert in a `try/except IntegrityError`, rolls back, and raises 409. The `SELECT ... FOR UPDATE` on the bed and room rows makes this path a last-resort guard rather than the primary mechanism, but it is required because two requests targeting the same bed or application can still both pass the pre-lock existence checks before either acquires its lock.

## Testing Strategy

**Unit / integration tests** (`backend/tests/`, pytest + httpx `TestClient`, run inside `backend/venv`):
- One test per 404/409/422 edge case enumerated in Requirements 3, 4, 8, 9 (e.g. unknown room/bed/allocation/complaint id, empty PATCH body, invalid `bed_status`/`status` query value, `active: true` on release, PATCH `status: pending`).
- The specific concurrency scenarios in Requirement 14.1-14.3 (double allocation on one bed, over-capacity allocation, same-application double allocation) as integration tests using two near-simultaneous requests against a real transaction, per Requirements 14.1-14.5.
- The migration upgrade/downgrade round trip on a database already containing rows (Requirement 14.10), extending the existing `test_migrations.py` pattern.
- Seed idempotence (`test_seed.py` pattern): running `seed.py` twice creates no duplicate rooms, beds, allocations, complaints or announcements.
- Frontend: Vitest component tests for the four new pages (render, form submission, error-detail display, reload-on-success), matching the existing `Applications.test.jsx` style; no property-based testing for UI rendering per the project's testing conventions.

**Property-based tests** (`backend/tests/test_property_hostel_portal.py` and similar, using `hypothesis`, the library already in use per `test_property_hostel.py`, minimum 100 iterations — reduced to `max_examples=25` with `deadline=None` for DB-backed tests as the existing file does, since each example performs real I/O against the per-test transaction-rolled-back session):

Each test is tagged with a comment referencing its design property, e.g.:
```python
# Feature: hostel-portal, Property 20: Occupancy and allocation invariants hold
# after any sequence of allocate/release operations
# Validates: Requirements 7.14
```

Properties 19 and 20 are the most involved: Property 20 is implemented as a Hypothesis stateful test (`RuleBasedStateMachine` or an equivalent generated-sequence-of-operations test) that applies random allocate/release calls against a small generated pool of rooms/beds/applications and asserts the occupancy and uniqueness invariants after every step, mirroring the existing `test_property_hostel.py` style of building fictional rows inside the per-example transaction. Property 19 (true concurrency) is implemented with a small, fixed number of iterations (not a full 100, since each iteration spins up real concurrent requests) using threads against the `TestClient` and a shared test database connection, consistent with Requirement 14.1's "second allocation request" framing; this is documented in the test file as an intentionally reduced iteration count for cost reasons, matching the "high-cost operations" guidance for property tests involving real concurrency.

All other properties (1-18, 21-36) are standard Hypothesis-generated-data tests following the exact structure of the existing `test_property_hostel.py`: generate random rooms/beds/applications/allocations/complaints/announcements inside the test's own transaction, call the endpoint or service function, and assert the property. Each property test lives in its own function and references exactly the design property it validates.
