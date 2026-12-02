# Design Document

## Overview

This feature completes the Student Portal: seven pages (Profile, Courses, Timetable, Results, Announcements, Hostel, Complaints) backed by seven endpoint groups under `/api/v1/students/me/...`, plus one schema migration. It builds directly on the finished `db-auth` spec (JWT auth, `get_current_user`, `require_role`, `get_current_student`) and `dashboards` spec (`Published_Result`, `Visible_Announcement`, `Latest_Application` query patterns, `ResourceState`, `useApiResource`, `PortalShell`, `DataTable`, `DashboardCard`, `StatCard`).

No new architectural layer is introduced. The design:
- Adds three nullable/defaulted columns via one Alembic migration (Requirement 1).
- Adds one new service module, `app/services/students.py`, holding the pure/query logic reused by both the dashboard (unchanged) and the new endpoints — course listing, timetable listing, results aggregation, announcements, hostel view model, complaints — plus extends `app/services/attendance.py`'s sibling, `grade.py`, for grade calculation.
- Extends `app/routers/students.py` with the new routes, all guarded by the existing `require_role("student")` + `get_current_student` dependency pair, so the student is always derived from the JWT.
- Adds one new frontend `StatusBadge` component, and seven new pages under `frontend/src/pages/student/`, wired into `App.jsx` and `sidebarItems.js`.

## Architecture

```mermaid
flowchart LR
    subgraph Frontend
        P1[Profile] --> AX[Axios api.js]
        P2[Courses] --> AX
        P3[Timetable] --> AX
        P4[Results] --> AX
        P5[Announcements] --> AX
        P6[Hostel] --> AX
        P7[Complaints] --> AX
    end
    AX -->|Bearer JWT| R[routers/students.py]
    R --> DEP[core/deps.py<br/>get_current_student]
    DEP --> R
    R --> SVC[services/students.py<br/>+ services/grade.py]
    SVC --> DB[(PostgreSQL)]
```

Every new endpoint follows the same shape already used by `GET /students/me/dashboard`:

```
router -> Depends(require_role("student")) -> Depends(get_current_student) -> service function(db, student) -> Pydantic response model
```

`get_current_student` (existing, `app/core/deps.py`) resolves the `Student` row from the JWT subject. No endpoint added by this spec accepts a student identifier as a path, query or body parameter; `Requirement 13.3` is enforced structurally because the dependency chain never reads one.

### Request flow for writes (PATCH profile, POST application, POST complaint)

```mermaid
sequenceDiagram
    participant FE as Frontend page
    participant API as FastAPI router
    participant SVC as services/students.py
    participant DB as PostgreSQL

    FE->>API: PATCH/POST with Pydantic-validated body (strict schema)
    API->>API: require_role("student") + get_current_student (from JWT)
    API->>SVC: service call (db, student, validated_payload)
    SVC->>DB: SELECT/INSERT with WHERE student_id = :id
    DB-->>SVC: row or IntegrityError (unique-partial-index race)
    SVC-->>API: domain result or raises HTTPException(409/422)
    API-->>FE: 200/201 body, or structured error (no stack trace)
```

## Components and Interfaces

### Backend

| Module | Responsibility |
|---|---|
| `app/models/student.py` | add `phone: str \| None`, `address: str \| None` |
| `app/models/hostel_application.py` | add `preferred_room_type`, `special_requirements`; partial unique index already modeled as a migration-only constraint (SQLAlchemy `Index(..., postgresql_where=...)`) |
| `app/models/complaint.py` | add `created_at` |
| `app/schemas/students.py` *(new)* | all new request/response Pydantic models for this spec (profile patch/out, courses, timetable, results, announcements, hostel, complaints) |
| `app/services/grade.py` *(new)* | `calculate_grade(percentage) -> str`, `course_percentage(pairs) -> Decimal` — the single Grade_Service |
| `app/services/students.py` *(new)* | query/aggregation functions for courses, timetable, results, announcements, hostel view, complaint creation/listing; reuses `enrolled_course_ids`, `select_latest_announcements`-style patterns from `app/services/dashboards.py` by extracting shared helpers where useful |
| `app/routers/students.py` | add `PATCH /me`, `GET/POST /me/courses`, `/me/timetable`, `/me/results`, `/me/announcements`, `/me/hostel`, `/me/hostel/application`, `/me/complaints` (GET+POST) |

`app/services/dashboards.py` is **not modified in behavior**: `build_student_dashboard`/`build_student_attendance` keep their existing signatures and output. Where this spec's new service needs the same query shape (e.g. visible announcements, latest application), it calls the existing `dashboards.py` helpers (`select_latest_application`, `select_latest_announcements` generalized with a `limit=None`) rather than re-implementing the query, per steering rule "one consistent name per concept" and to avoid duplicated SQL. `select_latest_announcements` gains an optional `limit: int | None` parameter (no behavior change for existing callers, which keep passing `LATEST_LIMIT`).

### Frontend

| Module | Responsibility |
|---|---|
| `frontend/src/components/StatusBadge.jsx` *(new)* | renders a colored label for `pending/approved/rejected/open/in_progress/resolved` |
| `frontend/src/pages/student/Profile.jsx` *(new)* | GET/PATCH `/students/me` |
| `frontend/src/pages/student/Courses.jsx` *(new)* | GET `/students/me/courses` |
| `frontend/src/pages/student/Timetable.jsx` *(new)* | GET `/students/me/timetable` |
| `frontend/src/pages/student/Results.jsx` *(new)* | GET `/students/me/results` |
| `frontend/src/pages/student/Announcements.jsx` *(new)* | GET `/students/me/announcements` |
| `frontend/src/pages/student/Hostel.jsx` *(new)* | GET `/students/me/hostel`, POST `/students/me/hostel/application` |
| `frontend/src/pages/student/Complaints.jsx` *(new)* | GET/POST `/students/me/complaints` |
| `frontend/src/config/sidebarItems.js` | add 7 student entries |
| `frontend/src/App.jsx` | add 7 routes under `/student`, wrapped by existing `ProtectedRoute` + `PortalShell` |

All pages use the existing `useApiResource` hook for GET and call `api.patch`/`api.post` directly (mirroring the pattern already used in `frontend/src/pages/faculty/MarkAttendance.jsx` and `frontend/src/pages/hostel/Applications.jsx`, which I'll confirm follows the same disable-while-pending / refresh-after-success shape before reuse) for writes, then call the GET hook's `reload()` on success.

## Data Models

### Migration `0003` (down_revision `0002`)

```python
# students
op.add_column("students", sa.Column("phone", sa.String(20), nullable=True))
op.add_column("students", sa.Column("address", sa.String(255), nullable=True))

# hostel_applications
op.add_column(
    "hostel_applications",
    sa.Column("preferred_room_type", sa.String(10), nullable=False, server_default="double"),
)
op.create_check_constraint(
    "ck_hostel_applications_preferred_room_type",
    "hostel_applications",
    "preferred_room_type IN ('single', 'double', 'shared')",
)
op.add_column("hostel_applications", sa.Column("special_requirements", sa.Text(), nullable=True))
op.create_index(
    "uq_hostel_applications_active_student_id",
    "hostel_applications",
    ["student_id"],
    unique=True,
    postgresql_where=sa.text("status IN ('pending', 'approved')"),
)

# complaints
op.add_column(
    "complaints",
    sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
)
```

`downgrade()` reverses each statement in opposite order (drop index, drop column, drop check constraint, drop column, drop column, drop column), matching the pattern in `0002_marks_published_and_rejection_reason.py`. This satisfies Requirement 1.6 (clean downgrade) and 1.7 (existing rows get `preferred_room_type='double'` and `created_at=now()` via server defaults, applied by PostgreSQL during `ADD COLUMN`).

The partial unique index is what makes Requirement 9.6 (concurrent application race) correct: a second `INSERT` for the same `student_id` while an active row exists raises a Postgres `UniqueViolation`, which the service layer catches and turns into `409`, matching the pattern already used for `hostel_allocations`' partial unique index on `bed_id`.

### SQLAlchemy model changes

```python
# app/models/student.py
phone: Mapped[str | None] = mapped_column(String(20), nullable=True)
address: Mapped[str | None] = mapped_column(String(255), nullable=True)
```

```python
# app/models/hostel_application.py
preferred_room_type: Mapped[str] = mapped_column(String(10), nullable=False, server_default="double")
special_requirements: Mapped[str | None] = mapped_column(Text, nullable=True)
__table_args__ = (
    CheckConstraint("status IN ('pending', 'approved', 'rejected')", name="status_valid"),
    CheckConstraint(
        "preferred_room_type IN ('single', 'double', 'shared')",
        name="preferred_room_type_valid",
    ),
    Index(
        "uq_hostel_applications_active_student_id",
        "student_id",
        unique=True,
        postgresql_where=text("status IN ('pending', 'approved')"),
    ),
)
```

```python
# app/models/complaint.py
created_at: Mapped[datetime] = mapped_column(
    DateTime(timezone=True), nullable=False, server_default=func.now()
)
```

### ER diagram update (`docs/diagrams/er-diagram.md`)

Add to the `students` entity: `string phone "nullable"`, `string address "nullable"`. Add to `hostel_applications`: `string preferred_room_type "single|double|shared"`, `text special_requirements "nullable"`. Add to `complaints`: `datetime created_at`. Add a note under "Constraints not shown above" for the new partial unique index on `hostel_applications.student_id`.

### Pydantic schemas (`app/schemas/students.py`)

```python
class StudentProfileOut(BaseModel):       # extends existing StudentProfile shape
    id: int; user_id: int; roll_number: str; program: str
    full_name: str; email: str
    phone: str | None; address: str | None

class StudentProfilePatch(BaseModel):     # extra="forbid"
    phone: str | None = None
    address: str | None = None
    # model_validator(mode="before"): require at least one of phone/address present
    # field_validator on phone: trim, allow None/empty->None, else match ^\+?\d{7,15}$
    # field_validator on address: trim, allow None/empty->None, else len<=255

class EnrolledCourseOut(BaseModel):
    id: int; code: str; title: str; faculty_full_name: str

class TimetableSlotOut(BaseModel):
    day_of_week: str; start_time: time; end_time: time
    course_code: str; course_title: str

class PublishedResultOut(BaseModel):
    assessment_type: str; score: Decimal; max_score: Decimal; published_at: datetime

class CourseResultsOut(BaseModel):
    course_id: int; course_code: str; course_title: str
    results: list[PublishedResultOut]
    total_score: Decimal; total_max_score: Decimal
    percentage: Percentage; grade: str

class ResultsOut(BaseModel):
    courses: list[CourseResultsOut]

class AnnouncementOut(BaseModel):
    id: int; title: str; body: str; created_at: datetime; course_code: str | None

class HostelApplicationCreate(BaseModel):  # extra="forbid"
    preferred_room_type: Literal["single", "double", "shared"]
    special_requirements: str | None = None
    # field_validator: trim special_requirements, len<=500, ""->None

class HostelApplicationView(BaseModel):
    id: int; status: str; preferred_room_type: str
    special_requirements: str | None; remarks: str | None; submitted_at: datetime

class HostelAllocationView(BaseModel):
    room_number: str; bed_label: str; allocated_at: datetime

class HostelMeOut(BaseModel):
    application: HostelApplicationView | None
    allocation: HostelAllocationView | None
    can_apply: bool

class ComplaintCreate(BaseModel):   # extra="forbid"
    description: str
    # field_validator: trim, 1..1000 chars

class ComplaintOut(BaseModel):
    id: int; description: str; status: str; created_at: datetime
```

All response models use `model_config = ConfigDict(from_attributes=True, extra="ignore")` matching the existing `_Out` base in `app/schemas/dashboards.py`; `Percentage` is the existing `Annotated[Decimal, PlainSerializer(...)]` type imported from `app/schemas/dashboards.py` (one consistent type per the steering convention).

### Grade service (`app/services/grade.py`)

```python
_THRESHOLDS = [(Decimal("85.00"), "A"), (Decimal("70.00"), "B"),
               (Decimal("60.00"), "C"), (Decimal("50.00"), "D")]

def calculate_grade(percentage: Decimal) -> str:
    for threshold, grade in _THRESHOLDS:
        if percentage >= threshold:
            return grade
    return "F"

def course_percentage(pairs: Iterable[tuple[Decimal, Decimal]]) -> Decimal:
    total_score = total_max = Decimal("0")
    for score, max_score in pairs:
        total_score += score
        total_max += max_score
    if total_max == 0:
        return Decimal("0.00")
    return (total_score * 100 / total_max).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
```

This mirrors `app/services/attendance.py`'s structure (single module, pure functions, `Decimal` + `ROUND_HALF_UP`, ties the rounding convention already established in the codebase).

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system—essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

**Property reflection.** Several prework items described the same underlying behavior from different angles and are consolidated below: the PATCH round-trip property (3.11) subsumes the plain "stores trimmed values" check (3.1), since a passing round trip requires correct storage. The results properties (7.1–7.6, 7.12) merge into one property over generated published/unpublished marks, since the "unpublished never appears" invariant is the same property viewed from the opposite direction. Complaint creation (11.1, 11.3) merge into one property, since storing the trimmed description is part of the same creation outcome. The hostel-view state-space property (10.1–10.4) already covers the approved-without-allocation case (10.5) as one point in its generated state space. A separate generic "ignores supplied identifier" property (13.3) is not written on its own; instead, each isolation property below (3, 7, 10, 12) is written to also cover a client-supplied foreign student identifier, since the dependency chain never reads one regardless of what the request body/path/query contains.

### Property 1: Contact details round trip

*For any* valid Phone_Number and Address (including null/omitted combinations), sending PATCH `/api/v1/students/me` with those values and then GET `/api/v1/students/me` returns the same trimmed values, and any field omitted from the PATCH body is unchanged from its previous stored value.

**Validates: Requirements 3.1, 3.2, 3.3, 3.11**

### Property 2: Profile patch rejects unknown or invalid fields

*For any* PATCH body that contains a field other than `phone`/`address` (e.g. `full_name`, `email`, `roll_number`, `program`, `role`, `user_id`, `id`), or that contains a `phone` not matching the Phone_Number format, or an `address` longer than 255 characters after trimming, the CMS_API returns status 422 and the Student's stored `phone`/`address`/all other fields remain exactly as before the request.

**Validates: Requirements 3.4, 3.5, 3.6**

### Property 3: Profile updates are isolated per student

*For any* two distinct Students A and B, patching A's profile (regardless of any student identifier supplied in the path, query string or body) never changes B's stored `phone`, `address` or any other field, and a subsequent GET by B returns B's own unmodified profile.

**Validates: Requirements 3.8, 13.1, 13.2, 13.3**

### Property 4: Enrolled courses list is exact, shaped and ordered

*For any* set of courses, faculty and enrollments generated for a Student, GET `/api/v1/students/me/courses` returns exactly one entry per Enrolled_Course of that Student (no entry for courses the Student is not enrolled in), each entry containing exactly the course id, code, title and faculty full name (never faculty email, `password_hash`, or any other field), ordered by course code ascending.

**Validates: Requirements 4.1, 4.2, 4.3, 4.4, 4.6**

### Property 5: Timetable slots are exact, shaped and ordered

*For any* set of courses, timetable slots and enrollments generated for a Student, GET `/api/v1/students/me/timetable` returns exactly the slots belonging to an Enrolled_Course of that Student, each with day of week, start time, end time, course code and course title, ordered by day of week (Monday to Sunday), then start time ascending, then slot id ascending.

**Validates: Requirements 5.1, 5.2, 5.3, 5.4**

### Property 6: Course percentage formula

*For any* list of (score, max_score) pairs, the Grade_Service's course percentage function returns the sum of scores divided by the sum of max scores, multiplied by 100 and rounded half-up to 2 decimal places, and returns 0.00 when the sum of max scores is 0.

**Validates: Requirements 6.2, 6.3**

### Property 7: Grade calculation is total and monotonic

*For any* percentage between 0.00 and 100.00 inclusive, `calculate_grade` returns exactly one of `A`, `B`, `C`, `D`, `F`; and *for any* two percentages p1 <= p2, `calculate_grade(p1)` is never a better grade than `calculate_grade(p2)` (a higher percentage never produces a strictly lower letter grade).

**Validates: Requirements 6.1, 6.5**

### Property 8: Published results only, correctly aggregated

*For any* set of marks (published and unpublished, across multiple courses) generated for a Student, GET `/api/v1/students/me/results` returns one `courses` entry for exactly each Enrolled_Course that has at least one Published_Result, with `total_score`, `total_max_score`, `percentage` and `grade` computed from that course's Published_Results only; every unpublished mark is absent from every field of the response (including totals, percentage and grade), courses with zero Published_Results are omitted entirely, and when every mark is unpublished the `courses` list is empty.

**Validates: Requirements 7.1, 7.2, 7.3, 7.5, 7.6, 7.7, 7.9, 7.12**

### Property 9: Results ordering

*For any* set of Published_Results across multiple courses for a Student, the `courses` list is ordered by course code ascending, and within each course the results are ordered by `published_at` ascending then `id` ascending.

**Validates: Requirements 7.4**

### Property 10: Results isolation

*For any* two distinct Students A and B each with their own marks and enrollments (and for any foreign student identifier supplied in the request), GET `/api/v1/students/me/results` for A never includes a mark belonging to B or a mark from a course A is not enrolled in.

**Validates: Requirements 7.8, 13.1, 13.2, 13.3**

### Property 11: Visible announcements are exact, shaped and ordered

*For any* set of announcements (global, i.e. `course_id` null, and per-course) and enrollments generated for a Student, GET `/api/v1/students/me/announcements` returns exactly the Visible_Announcements of that Student (global ones plus ones for an Enrolled_Course, excluding announcements of courses the Student is not enrolled in), each with id, title, body, `created_at` and course code (null for global), ordered by `created_at` descending then `id` descending, and never including `posted_by_user_id` or any other field.

**Validates: Requirements 8.1, 8.2, 8.3, 8.4, 8.8**

### Property 12: Announcement limit is respected

*For any* valid integer `limit` from 1 to 100 and any generated set of Visible_Announcements, the response contains at most `limit` announcements, and when `limit` is omitted the response contains at most 50; *for any* `limit` value outside 1–100 or that is not an integer, the CMS_API returns status 422.

**Validates: Requirements 8.5, 8.6, 8.7**

### Property 13: Hostel view is a deterministic function of application and allocation state

*For any* combination of Latest_Application state (none, pending, approved, rejected) and Active_Allocation presence generated for a Student, GET `/api/v1/students/me/hostel` returns: `application` as null only when there is no application, else the Latest_Application's id/status/`preferred_room_type`/`special_requirements`/`submitted_at`; `remarks` equal to the rejection reason only when status is `rejected`, else null; `allocation` as null whenever there is no Active_Allocation (including when status is `approved`), else the room number, bed label and `allocated_at` of the Active_Allocation; and `can_apply` true if and only if there is no Active_Application (status not `pending` and not `approved`).

**Validates: Requirements 10.2, 10.3, 10.4, 10.5, 10.7**

### Property 14: Hostel view isolation

*For any* two distinct Students A and B each with their own applications and allocations (and for any foreign student identifier supplied in the request), GET `/api/v1/students/me/hostel` for A never returns B's application, allocation, room or bed data.

**Validates: Requirements 10.6, 13.1, 13.2, 13.3**

### Property 15: Hostel application creation succeeds exactly once when none is active

*For any* valid Hostel_Preferences, when the Student has no Active_Application the CMS_API creates a `hostel_applications` row with status `pending` and the submitted `preferred_room_type`/trimmed `special_requirements`, returns status 201, and the identifier used for `student_id` is always the JWT-derived Student regardless of any identifier supplied in the request.

**Validates: Requirements 9.1, 9.2**

### Property 16: Hostel application rejected while active

*For any* Student whose Latest_Application has status `pending` or `approved`, POST `/api/v1/students/me/hostel/application` with any valid Hostel_Preferences returns status 409 and creates no `hostel_applications` row.

**Validates: Requirements 9.4**

### Property 17: Hostel application input validation

*For any* `preferred_room_type` that is missing or not one of `single`/`double`/`shared`, or any `special_requirements` longer than 500 characters after trimming, or any body containing a field outside `preferred_room_type`/`special_requirements` (e.g. `status`, `rejection_reason`, `submitted_at`), POST `/api/v1/students/me/hostel/application` returns status 422 and creates no row.

**Validates: Requirements 9.7, 9.8**

### Property 18: Complaint creation requires an active allocation

*For any* valid Complaint_Description, POST `/api/v1/students/me/complaints` succeeds with status 201, status `open` and the trimmed description stored, if and only if the Student has an Active_Allocation; when the Student has no Active_Allocation, the same request for any description always returns status 409 and creates no row.

**Validates: Requirements 11.1, 11.3, 11.7**

### Property 19: Complaint input validation

*For any* `description` that is missing, empty, whitespace-only, or longer than 1000 characters after trimming, or any body containing a field other than `description` (e.g. `status`, `student_id`), POST `/api/v1/students/me/complaints` returns status 422 and creates no row.

**Validates: Requirements 11.5, 11.6**

### Property 20: Complaints list is exact, shaped and ordered, and isolated

*For any* set of complaints generated across two distinct Students A and B, GET `/api/v1/students/me/complaints` for A returns exactly A's complaints (never one of B's, and unaffected by any foreign student identifier supplied in the request), each with id, description, status and `created_at`, ordered by `created_at` descending then `id` descending.

**Validates: Requirements 12.1, 12.2, 12.3, 12.4, 13.1, 13.2, 13.3**

## Error Handling

All error handling reuses the existing global infrastructure in `app/main.py` (the `RequestValidationError` handler that strips `input`/`ctx` from 422 bodies, and the catch-all `Exception` handler that logs only the exception type and route, never the request body or a user row). No new exception handlers are added.

| Condition | Status | Where enforced |
|---|---|---|
| Missing/invalid/expired token | 401 | `get_current_user` (existing) |
| Role other than `student` | 403 | `require_role("student")` (existing) |
| Authenticated student has no `students` row | 404 | `get_current_student` (existing) |
| PATCH body has extra field, or invalid phone/address | 422 | `StudentProfilePatch` (`extra="forbid"` + field validators) |
| PATCH body has neither `phone` nor `address` | 422 | `StudentProfilePatch` model validator |
| Hostel application body has extra field or invalid `preferred_room_type`/`special_requirements` | 422 | `HostelApplicationCreate` (`extra="forbid"` + validators) |
| Hostel application while an Active_Application exists | 409 | `app/services/students.py::create_hostel_application`, catching the partial-unique-index violation as well as a pre-check, so the race in Requirement 9.6 is also covered: the pre-check handles the common case and the `IntegrityError` catch on the partial unique index handles the race, both mapped to 409 |
| Complaint body has extra field or invalid `description` | 422 | `ComplaintCreate` (`extra="forbid"` + validator) |
| Complaint without an Active_Allocation | 409 | `app/services/students.py::create_complaint`, detail states a hostel allocation is required |
| `limit` query param outside 1–100 or non-integer | 422 | FastAPI/Pydantic `Query(ge=1, le=100)` on the announcements endpoint |
| Any unhandled exception | 500, generic body, no stack trace | existing catch-all handler in `app/main.py` |

Frontend write pages (Profile, Hostel application form, Complaint form) catch the Axios error, read `error.response?.data?.detail`, display it, keep the user's entered values, and re-enable the submit control — mirroring the existing pattern in `frontend/src/pages/faculty/MarkAttendance.jsx`. Read pages reuse `ResourceState`, which already renders the loading, 403, 401 (silently, since the interceptor redirects to `/login`) and generic-error-with-Retry states.

## Testing Strategy

### Backend

**Unit tests** (pytest, `backend/tests/`):
- `test_grade_service.py`: boundary values for `calculate_grade` (85.00, 84.99, 70.00, 69.99, 60.00, 59.99, 50.00, 49.99) as concrete examples (Requirement 19.11), plus `course_percentage` with a zero-max-score edge case.
- `test_student_profile_endpoints.py`: PATCH with only `phone`, only `address`, clearing a value, 422 for `full_name`/`roll_number`/`email`/`program`, 422 for an invalid phone (concrete examples per Requirement 19.7).
- `test_hostel_application_endpoints.py`: first application succeeds, second pending application returns 409, application after approval returns 409, application after rejection succeeds, invalid room type returns 422 (concrete examples per Requirement 19.8).
- `test_hostel_me_endpoint.py`: allocation null before allocation, shows room/bed after active allocation, null again when allocation `active` is false (Requirement 19.9).
- `test_complaint_endpoints.py`: success with Active_Allocation, 409 without one, 422 for empty description and for an extra `status` field (Requirement 19.10).
- `test_migrations.py` (extended): upgrade/downgrade of migration `0003` succeeds against the existing migration test setup (Requirement 19.12), following the pattern already in the file for `0001`/`0002`.
- `test_hostel_application_concurrency.py`: two concurrent `INSERT`s for the same student against the partial unique index — one connection commits, the second raises `IntegrityError`/is rejected with 409 (Requirement 9.6; integration-style, not property-based, per the prework classification).
- For every endpoint added or changed by this spec: one 401-without-token test and one 403-per-other-role test (`faculty`, `hostel_admin`, `system_admin`), extending the existing `test_auth_rbac.py` pattern (Requirement 19.2, 19.3).

**Property-based tests** (Hypothesis, already a dependency in `backend/requirements.txt`; the repository already uses it under `backend/tests/test_property_*.py`, so this spec follows that existing convention rather than introducing a new library):
- Minimum 100 examples per test (Hypothesis default `max_examples=100` or explicit `@settings(max_examples=100)`), each tagged with a comment referencing its design property, e.g. `# Feature: student-portal, Property 1: Contact details round trip`.
- One Hypothesis test per property listed above (Properties 1–20), using strategies that build random but schema-valid `Student`/`Course`/`Enrollment`/`Mark`/`Announcement`/`HostelApplication`/`HostelAllocation`/`Complaint` rows against the migrated test database (via the existing `db_session`/`client`/`auth_headers` fixtures in `backend/tests/conftest.py`), mirroring the existing `test_property_student_dashboard_isolation.py` and `test_property_course_attendance.py` style.
- Properties 6 and 7 (grade/percentage) run directly against the pure `app/services/grade.py` functions with `Decimal` strategies (`st.decimals` bounded and quantized), no database needed, keeping those tests fast.

### Frontend

**Unit/component tests** (Vitest + Testing Library, mirroring `frontend/src/pages/student/Dashboard.test.jsx` and `frontend/src/pages/hostel/Applications.test.jsx`):
- Profile page: renders fetched values; Save sends PATCH with only `{ phone, address }`; Save is disabled while the request is in flight; shows the server error detail on failure and keeps entered values (Requirement 19.13).
- Results page: renders the empty-state message when `courses` is empty (Requirement 19.13).
- Hostel page: hides the application form when `can_apply` is false, shows it when true; renders "No application submitted" when `application` is null; renders room number and bed label when `allocation` is present (Requirement 19.13).
- Courses, Timetable, Announcements, Complaints pages: empty-state rendering and basic data rendering, following the existing `DataTable`/`DashboardCard` empty-message conventions — example-based tests, since these are UI rendering checks, not candidates for property-based testing per the PBT applicability guidance.
- `StatusBadge`: one example test per status value, asserting a distinct class/color is applied.

**Why PBT is not used on the frontend**: all frontend work in this spec is UI rendering, form wiring and routing (snapshot/example territory per the PBT guidance above); the frontend has no pure transformation logic of its own — all aggregation (grades, filtering, ordering) happens in the backend and is covered by backend property tests.

### Running tests

Per the tech steering rules, all backend commands run inside `backend/venv` (Python 3.13): `.\venv\Scripts\activate` then `pytest`. Frontend tests run with `npm run test` (Vitest `--run`, already configured in `frontend/package.json`), and the user should run `npm run test` manually rather than relying on a watch process.
