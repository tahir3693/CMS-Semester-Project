# Design Document

## Overview

This spec builds the first working screens of the three role portals on top of `spec/db-auth`. It adds two schema columns (`marks.is_published`, `marks.published_at`, `hostel_applications.rejection_reason`), six read endpoints (student dashboard, student attendance, faculty dashboard, faculty course list, course attendance read, hostel dashboard, hostel application list) and two write endpoints (course attendance upsert, hostel application review), plus the React pages and shared components that consume them.

Design goals:
- Every aggregation (percentages, "latest N", counts) lives in one backend service function per concept, called by exactly one router each, so the same number is never computed two different ways (tech.md rule 8, Requirement 2).
- Every endpoint derives its "whose data" scope from the JWT via `get_current_user`/`get_current_student`/`get_current_faculty`, never from a client-supplied id (tech.md rules 1–3).
- The attendance upsert is a true upsert keyed by the existing `uq_attendance_student_id_course_id_attendance_date` constraint, and is atomic: either the whole batch is written or none of it is.
- Frontend components (`DashboardCard`, `StatCard`, `DataTable`, `Sidebar`) are generic and data-driven; pages supply data and columns, components only render.

## Architecture

```mermaid
graph TB
    subgraph Frontend
        SDash[Student Dashboard]
        SAtt[Student Attendance]
        FDash[Faculty Dashboard]
        FMark[Faculty Mark Attendance]
        HDash[Hostel Dashboard]
        HApp[Hostel Applications]
        Shared[Shared: DashboardCard, StatCard, DataTable, Sidebar]
        ApiClient[services/api.js]
    end

    subgraph Backend_Routers
        StudentsR[routers/students.py]
        FacultyR[routers/faculty.py]
        CoursesR[routers/courses.py new]
        HostelR[routers/hostel.py]
    end

    subgraph Services
        AttSvc[services/attendance.py: percentage]
        DashSvc[services/dashboards.py: student/faculty/hostel aggregations]
        HostelSvc[services/hostel.py: available beds, application review]
    end

    subgraph Data
        PG[(PostgreSQL)]
        Alembic2[alembic/versions/0002_...]
    end

    SDash --> ApiClient --> StudentsR
    SAtt --> ApiClient
    FDash --> ApiClient --> FacultyR
    FMark --> ApiClient --> CoursesR
    HDash --> ApiClient --> HostelR
    HApp --> ApiClient --> HostelR

    StudentsR --> DashSvc
    StudentsR --> AttSvc
    FacultyR --> DashSvc
    FacultyR --> AttSvc
    CoursesR --> AttSvc
    HostelR --> HostelSvc
    DashSvc --> PG
    AttSvc --> PG
    HostelSvc --> PG
    Alembic2 --> PG

    SDash -.uses.-> Shared
    SAtt -.uses.-> Shared
    FDash -.uses.-> Shared
    FMark -.uses.-> Shared
    HDash -.uses.-> Shared
    HApp -.uses.-> Shared
```

### Key architectural decisions

1. **New `courses` router.** `GET /api/v1/faculty/me/courses`, `GET /api/v1/courses/{course_id}/attendance` and `POST /api/v1/courses/{course_id}/attendance` live in a new `backend/app/routers/courses.py` (matching structure.md's router list: `courses`, `attendance`), mounted under `/api/v1`. The faculty-me-courses listing could live in `faculty.py`, but since it is a thin wrapper around the same "assigned course" concept used by the course-scoped endpoints, keeping the course-identity logic in one router avoids duplicating the ownership check in two files.

2. **One service module per aggregation concern**, not one per router, so the same calculation is reused verbatim:
   - `app/services/attendance.py` — `attendance_percentage(present, total) -> Decimal`, plus a `summarize_attendance(rows) -> AttendanceCounts` helper used by both the student attendance endpoint and the faculty "recent attendance" aggregation.
   - `app/services/dashboards.py` — `build_student_dashboard(db, student)`, `build_student_attendance(db, student)`, `build_faculty_dashboard(db, faculty)`, pure read aggregations with no side effects.
   - `app/services/hostel.py` — `count_available_beds(db)`, `review_application(db, application, decision)` (the only place that mutates a `hostel_applications` row outside creation).

3. **Attendance percentage is computed with integer present/total counts, in Python, after one grouped SQL query per scope** (`GROUP BY status` or `GROUP BY course_id, status`), not with SQL `AVG`/division, so rounding (`ROUND(..., 2)`) happens in exactly one Python function and matches Requirement 2 exactly (`present / total * 100`, 2 decimal places, `0.00` when `total == 0`). `Decimal` is used throughout (not `float`) to avoid binary floating-point rounding surprises, consistent with `Mark.score`/`Mark.max_score` already using `Numeric`.

4. **"Latest N" selection (latest 3 results, latest 3 announcements, latest application) is done in SQL** with `ORDER BY <col> DESC, id DESC LIMIT N`, not in Python, so the tie-break on `id` is enforced by the same `ORDER BY` the property tests exercise against an in-memory model of the same rule. The visibility filter for announcements (`course_id IS NULL OR course_id IN (enrolled course ids)`) is applied as a `WHERE` clause before the `LIMIT`.

5. **Attendance upsert uses "select existing row, update in place, else insert" inside one DB transaction**, keyed by the `(student_id, course_id, attendance_date)` unique constraint already in the schema. All validation (enrollment membership, duplicate `student_id` in the payload, date not in the future) happens before any write, and the whole batch is one transaction (`db.commit()` once at the end; any validation failure raises before any `db.add`), which gives atomicity without needing `ON CONFLICT` SQL and keeps the upsert logic testable as a pure function over `(existing_rows, requested_pairs) -> (to_update, to_insert)`.

6. **Available beds is computed as an `OUTER JOIN`/`NOT EXISTS`-style count**: a bed is available when no row in `hostel_allocations` references it with `active = true`. Because `hostel_allocations` already enforces "at most one active allocation per bed" via the partial unique index (`uq_hostel_allocations_active_bed_id` from db-auth), the count is simply `total_beds - count(distinct bed_id where active)`.

7. **Ownership/403 checks for course-scoped endpoints are a single dependency** `get_assigned_course(course_id, faculty) -> Course`, used by both the GET and POST attendance endpoints, so the 404-vs-403 precedence (course missing → 404; course exists but not assigned → 403) is defined once.

8. **Frontend pages hold no business logic beyond calling one endpoint and passing the JSON straight into shared components.** No percentage, ordering, or filtering is recomputed in JavaScript; the backend response is already in final display shape.

## Components and Interfaces

### Backend

| Component | Path | Responsibility |
|---|---|---|
| Migration `0002` | `backend/alembic/versions/0002_*.py` | Adds `marks.is_published` (bool, NOT NULL, default false), `marks.published_at` (timestamptz, nullable), `hostel_applications.rejection_reason` (text, nullable). `down_revision = "0001"`. Downgrade drops the three columns. |
| `Mark` model | `backend/app/models/mark.py` | Adds `is_published: Mapped[bool]` (`server_default=text("false")`), `published_at: Mapped[datetime | None]`. |
| `HostelApplication` model | `backend/app/models/hostel_application.py` | Adds `rejection_reason: Mapped[str | None]` (`Text`). |
| `services/attendance.py` | new | `attendance_percentage(present: int, total: int) -> Decimal`; `AttendanceCounts` dataclass (`present`, `absent`, `leave`, `total`, `percentage`); `summarize(rows: list[Attendance]) -> AttendanceCounts`. |
| `services/dashboards.py` | new | `build_student_dashboard`, `build_student_attendance`, `build_faculty_dashboard` — each takes a `Session` and the owning `Student`/`Faculty` row, returns a schema-ready dataclass/dict. |
| `services/hostel.py` | new | `count_available_beds(db) -> int`; `build_hostel_dashboard(db) -> HostelDashboard`; `review_application(db, application, decision, reason) -> HostelApplication`. |
| `schemas/dashboards.py` | new | Pydantic v2 response models: `StudentDashboardOut`, `StudentAttendanceOut`, `CourseAttendanceSummary`, `FacultyDashboardOut`, `AssignedCourseOut`, `RecentAttendanceOut`, `HostelDashboardOut`. |
| `schemas/attendance.py` | new | `AttendanceRecordIn` (`student_id: int`, `status: Literal["present","absent","leave"]`), `AttendanceUpsertIn` (`attendance_date: date`, `records: list[AttendanceRecordIn]`, min length 1), `AttendanceRosterOut`, `AttendanceUpsertOut`. |
| `schemas/hostel.py` | new | `HostelApplicationOut`, `HostelApplicationReviewIn` (`status: Literal["approved","rejected"]`, `rejection_reason: str | None`). |
| `core/deps.py` | updated | Adds `get_current_faculty(user, db) -> Faculty` (mirrors `get_current_student`), and `get_assigned_course(course_id, faculty, db) -> Course` (404 if course missing, 403 if `course.faculty_id != faculty.id`). |
| `routers/students.py` | updated | Adds `GET /students/me/dashboard`, `GET /students/me/attendance`. |
| `routers/faculty.py` | updated | Adds `GET /faculty/me/dashboard`. |
| `routers/courses.py` | new | `GET /faculty/me/courses` *(mounted here for ownership-logic locality — see decision 1)*, `GET /courses/{course_id}/attendance`, `POST /courses/{course_id}/attendance`. |
| `routers/hostel.py` | updated | Adds `GET /hostel/dashboard`, `GET /hostel/applications`, `PATCH /hostel/applications/{id}`. |

**Endpoint contracts**

```
GET /api/v1/students/me/dashboard   (role: student)
200: { profile: {full_name, email, roll_number, program},
       enrolled_courses_count: int,
       overall_attendance_percentage: "12.34",
       latest_results: [{course_code, course_title, assessment_type, score, max_score}] (<=3),
       latest_announcements: [{title, body, created_at, course_code|null}] (<=3),
       hostel_application: {status, rejection_reason|null} | null }

GET /api/v1/students/me/attendance   (role: student)
200: { overall_attendance_percentage: "12.34",
       courses: [{course_id, course_code, course_title, present_count, absent_count,
                  leave_count, total_classes, attendance_percentage}] }

GET /api/v1/faculty/me/dashboard   (role: faculty)
200: { assigned_courses: [{id, code, title, enrolled_students_count}],
       total_enrolled_students: int,
       recent_attendance: [{course_id, attendance_date: date|null,
                             present_count, absent_count, leave_count}] }

GET /api/v1/faculty/me/courses   (role: faculty)
200: [{id, code, title}]

GET /api/v1/courses/{course_id}/attendance?date=YYYY-MM-DD   (role: faculty, must own course)
200: { course_id, date, students: [{student_id, roll_number, full_name, status: "present"|"absent"|"leave"|null}] }
404: course does not exist
403: course exists, not assigned to caller
422: date missing/invalid

POST /api/v1/courses/{course_id}/attendance   (role: faculty, must own course)
Body: { attendance_date: "YYYY-MM-DD", records: [{student_id, status}] }
200: { course_id, attendance_date, created_count, updated_count, records: [...] }
404 / 403: same as GET
422: empty records / dup student_id / non-enrolled student_id / bad date / future date / bad status

GET /api/v1/hostel/dashboard   (role: hostel_admin)
200: { total_rooms, available_beds, pending_applications, open_complaints }

GET /api/v1/hostel/applications?status=pending|approved|rejected   (role: hostel_admin)
200: [{id, student_full_name, student_roll_number, status, rejection_reason|null, submitted_at}]
422: status not one of the three values

PATCH /api/v1/hostel/applications/{id}   (role: hostel_admin)
Body: { status: "approved"|"rejected", rejection_reason?: string }
200: updated application (same shape as list item)
404: application does not exist
409: application status is not "pending"
422: rejected without a valid 1-500 char trimmed reason, or status not approved/rejected
```

### Frontend

| Component | Path | Responsibility |
|---|---|---|
| `DashboardCard` | `frontend/src/components/DashboardCard.jsx` | Rewritten to accept `title`, optional `description`, and `children` (currently only `title`/`description`). Renders arbitrary content, not just a placeholder string. |
| `StatCard` | `frontend/src/components/StatCard.jsx` (new) | Props `label`, `value`, optional `secondaryText`. |
| `DataTable` | `frontend/src/components/DataTable.jsx` (new) | Props `columns: [{key, header, render?}]`, `data: []`, `emptyMessage`. Wraps itself in an `overflow-x-auto` container; renders `emptyMessage` when `data.length === 0`. |
| `Sidebar` | `frontend/src/components/Sidebar.jsx` | Rewritten to take `items: [{label, path}]` and use `NavLink` for active-route styling and client-side navigation (currently renders static label strings with no links). |
| `useApiResource` hook | `frontend/src/hooks/useApiResource.js` (new) | Small hook: `{data, loading, error, reload}` wrapping an Axios call; centralizes the loading/error/retry pattern reused by every page (Requirement 13). |
| `PortalShell` | `frontend/src/components/PortalShell.jsx` | Updated to route `sidebarItems` as `{label, path}` pairs per role and render `<Outlet/>`-based nested routes instead of a fixed card list. |
| Student pages | `frontend/src/pages/student/Dashboard.jsx`, `Attendance.jsx` (new) | Call the two student endpoints; render per Requirement 15. |
| Faculty pages | `frontend/src/pages/faculty/Dashboard.jsx`, `MarkAttendance.jsx` (new) | Call the faculty endpoints; `MarkAttendance` holds local form state for the roster + date + statuses. |
| Hostel pages | `frontend/src/pages/hostel/Dashboard.jsx`, `Applications.jsx` (new) | Call the hostel endpoints; `Applications` holds the status filter and per-row approve/reject UI state. |
| `App.jsx` | `frontend/src/App.jsx` | Adds the 6 nested routes under `/student`, `/faculty`, `/hostel` listed in Requirement 14.10. |

## Data Models

```mermaid
erDiagram
    MARKS {
        int id PK
        int student_id FK
        int course_id FK
        string assessment_type
        numeric score
        numeric max_score
        boolean is_published "NEW: default false"
        timestamptz published_at "NEW: nullable"
    }
    HOSTEL_APPLICATIONS {
        int id PK
        int student_id FK
        string status
        timestamptz submitted_at
        text rejection_reason "NEW: nullable"
    }
```

No other tables change. `attendance`, `enrollments`, `courses`, `announcements`, `hostel_beds`, `hostel_allocations`, `complaints` are read-only in this spec (already created by `0001_initial_schema`).

**Migration `0002`** (Requirement 1):

```python
def upgrade() -> None:
    op.add_column("marks", sa.Column("is_published", sa.Boolean(), nullable=False, server_default=sa.text("false")))
    op.add_column("marks", sa.Column("published_at", sa.DateTime(timezone=True), nullable=True))
    op.add_column("hostel_applications", sa.Column("rejection_reason", sa.Text(), nullable=True))

def downgrade() -> None:
    op.drop_column("hostel_applications", "rejection_reason")
    op.drop_column("marks", "published_at")
    op.drop_column("marks", "is_published")
```

`server_default` guarantees existing `marks` rows get `is_published = false` (Requirement 1.7) without a data migration step.

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: Attendance percentage is present/total scaled to 100, rounded to 2 decimals, bounded

For any non-negative integers `present` and `total` with `present <= total`, `attendance_percentage(present, total)` equals `round(present / total * 100, 2)` when `total > 0`, equals `0.00` when `total == 0`, and always lies within `[0.00, 100.00]`.

**Validates: Requirements 2.1, 2.2, 2.5**

### Property 2: Student ownership is JWT-derived regardless of supplied identifiers

For any two distinct students A and B, and any identifiers for B (student id, user id, roll number) supplied in the query string or request body of a request authenticated as A to `/students/me/dashboard` or `/students/me/attendance`, the response always describes A's own data and never contains any value unique to B.

**Validates: Requirements 3.2, 4.5**

### Property 3: Latest-3 published results are correctly filtered, limited and ordered

For any set of marks belonging to a student with randomly assigned `is_published` flags and `published_at` timestamps, the `latest_results` returned contains at most 3 entries, every entry has `is_published = true`, no unpublished mark appears, and the entries are ordered by `published_at` descending then `id` descending.

**Validates: Requirements 3.6, 3.7**

### Property 4: Latest-3 visible announcements are correctly filtered, limited and ordered

For any set of announcements with randomly assigned `course_id` (including `NULL` and courses the student is/is not enrolled in) and `created_at` timestamps, the `latest_announcements` returned contains at most 3 entries, every entry's `course_id` is either `NULL` or a course the student is enrolled in, no announcement from a non-enrolled course appears, and the entries are ordered by `created_at` descending then `id` descending.

**Validates: Requirements 3.8, 3.9**

### Property 5: Latest hostel application selection

For any set of hostel applications belonging to a student with randomly assigned `submitted_at` timestamps, the `hostel_application` returned is `null` when the set is empty, and otherwise is exactly the application with the greatest `submitted_at`, ties broken by the greatest `id`.

**Validates: Requirements 3.10**

### Property 6: Student attendance isolation across students and courses

For any attendance records belonging to other students, or to courses the calling student is not enrolled in, those records never contribute to the calling student's `courses` list or `overall_attendance_percentage`.

**Validates: Requirements 4.6**

### Property 7: Faculty course and enrollment aggregation is faithful and isolated

For any set of courses (some assigned to the calling faculty member, some assigned to others) and any set of enrollments across those courses, `assigned_courses` contains exactly the courses assigned to the caller, each `enrolled_students_count` equals the number of enrollment rows for that course, `total_enrolled_students` equals the number of distinct students enrolled in at least one of the caller's courses, and no course assigned to another faculty member appears anywhere in the response.

**Validates: Requirements 5.3, 5.4, 5.7**

### Property 8: Recent attendance reflects the most recent date per assigned course

For any set of attendance records across multiple dates for an assigned course, the `recent_attendance` entry for that course reports `attendance_date` equal to the maximum `attendance_date` present, with `present_count`/`absent_count`/`leave_count` equal to the counts of records on exactly that date; when the course has no attendance records, the entry reports `attendance_date` null and all counts zero.

**Validates: Requirements 5.5, 5.6**

### Property 9: Course attendance roster is complete, correctly matched and ordered

For any set of students enrolled in a course and any subset of them with an attendance record on a given date, the roster returned contains exactly one entry per enrolled student, each entry's `status` equals that student's recorded status for that date or `null` when no record exists, and the entries are ordered by roll number ascending.

**Validates: Requirements 7.1, 7.2, 7.3**

### Property 10: Course ownership guards access by faculty

For any course and any faculty member, a request to read or save that course's attendance returns 403 when the course is assigned to a different faculty member, regardless of the request's otherwise-valid contents, and no attendance record is created or modified as a result.

**Validates: Requirements 6.2, 7.5, 8.6**

### Property 11: Attendance upsert is idempotent and matches input exactly

For any course, date, and list of `(student_id, status)` pairs with distinct, enrolled `student_id`s, submitting the upsert request and then submitting the identical request again leaves the stored attendance rows for that `(course, date)` identical after both submissions, and after either submission every submitted pair is reflected by exactly one attendance row with that status, with no extra rows for that `(course, date)`.

**Validates: Requirements 8.1, 8.2, 8.3**

### Property 12: Invalid attendance batches are rejected atomically

For any attendance upsert request whose `records` contains a duplicate `student_id`, or a `student_id` not enrolled in the course, the request is rejected with 422 and the set of stored attendance rows for that course and date is unchanged from before the request.

**Validates: Requirements 8.7, 8.8, 8.10**

### Property 13: Available beds excludes only actively allocated beds

For any set of hostel beds and hostel allocations with randomly assigned `active` flags, the count of available beds equals the number of beds for which no associated allocation has `active = true`; a bed with only inactive allocations (or none) counts as available, and a bed with at least one active allocation does not.

**Validates: Requirements 9.3**

### Property 14: Hostel application list ordering and status filter

For any set of hostel applications with randomly assigned `status` and `submitted_at` values, the unfiltered list returned equals all applications ordered by `submitted_at` descending then `id` descending, and the list returned with a `status` query parameter equals exactly the subset with that status, in the same order.

**Validates: Requirements 10.1, 10.3**

### Property 15: Application list responses never expose unlisted fields

For any hostel application and its linked student/user row, the serialized list item contains only `id`, `student_full_name`, `student_roll_number`, `status`, `rejection_reason`, `submitted_at`, and never contains `password_hash` or any other field of the underlying `User` or `HostelApplication` rows.

**Validates: Requirements 10.5**

### Property 16: Approving a pending application only changes status and reason

For any pending hostel application, approving it results in `status = "approved"`, `rejection_reason = null`, and the set of `hostel_allocations` rows is identical (same rows, same fields) before and after the call.

**Validates: Requirements 11.1, 11.3**

### Property 17: Rejecting stores the trimmed reason

For any pending hostel application and any string that, after trimming leading/trailing whitespace, has length between 1 and 500 characters, rejecting the application with that string results in `status = "rejected"` and `rejection_reason` equal to the trimmed string.

**Validates: Requirements 11.2**

### Property 18: Invalid rejection reasons are rejected without side effects

For any pending hostel application and any reason string that is missing, empty, whitespace-only, or longer than 500 characters after trimming, the review request returns 422 and the application's `status` and `rejection_reason` are unchanged from before the request.

**Validates: Requirements 11.4**

### Property 19: Reviewing a non-pending application is refused

For any hostel application whose status is `approved` or `rejected`, any further review request (approve or reject, with an otherwise-valid body) returns 409 and leaves the application's `status` and `rejection_reason` unchanged.

**Validates: Requirements 11.7**

## Error Handling

- **Validation (422)**: every request body is a Pydantic v2 schema (`AttendanceUpsertIn`, `HostelApplicationReviewIn`). `Literal` types enforce `status` enums (`present`/`absent`/`leave`, `approved`/`rejected`). A `field_validator` on `rejection_reason` trims whitespace and enforces length 1–500 only when `status == "rejected"`; this mirrors the existing `main.py` `RequestValidationError` handler, which already strips echoed input before returning errors, so no password or other sensitive value is ever reflected. The `date` query parameter on `GET /courses/{id}/attendance` uses FastAPI's native `date` type coercion, which yields 422 automatically for a missing or malformed value.
- **Not found (404)**: raised by `get_assigned_course` when the `course_id` path parameter does not match any row, and by the application-review endpoint when the `{id}` path parameter does not match any `hostel_applications` row. Raised before any role/ownership check that depends on the row existing, consistent with Requirement 7.4 ordering (404 before the 403 ownership check).
- **Forbidden (403)**: raised by `require_role` for a wrong role, and by `get_assigned_course` when the course exists but `course.faculty_id != faculty.id`. Both paths return the generic `{"detail": "Insufficient permissions"}` already used in `deps.py`, never revealing which faculty member the course belongs to.
- **Conflict (409)**: raised by `review_application` when `application.status != "pending"`, with `{"detail": "Application has already been reviewed"}`.
- **Unauthorized (401)**: unchanged — `get_current_user` already handles missing/invalid/expired tokens for every new endpoint since they all depend on `require_role`.
- **Atomicity**: the attendance upsert and application review each perform all validation (including DB lookups for enrollment membership) before the first `db.add`/attribute mutation, and commit exactly once at the end of the request. Because `db_session` in tests runs inside an outer transaction with `join_transaction_mode="create_savepoint"`, a mid-request exception propagates past the router without a partial commit, which is what Property 12, 16, 18 and 19 assert against.
- **Frontend**: the `useApiResource` hook and a shared Axios response path (reusing the existing `api.js` interceptor for 401) implement Requirement 13 once: a loading flag while the request is in flight, a 5xx/network error rendering a Retry button that calls `reload()`, a 403 rendering a permission message, and 401 already redirecting to `/login` via the existing interceptor. Save/review forms (Mark Attendance, Hostel Applications) keep their own local `error`/`success` state rather than using the hook, since they need to preserve entered values on failure (Requirement 13.5) and show a transient success message (Requirement 13.6).

## Testing Strategy

**Unit and integration tests** (pytest + httpx `TestClient`, reusing the `client`/`users`/`auth_headers`/`db_session` fixtures from `backend/tests/conftest.py`):
- One success-case test per new endpoint with the correct role (Requirement 18.1).
- One 401-without-token test per new endpoint (Requirement 18.2), parametrized over the endpoint list.
- One 403-wrong-role test per new endpoint, parametrized over every role not accepted (Requirement 18.3).
- `test_migrations.py` extended with an upgrade/downgrade round trip for revision `0002` against the existing throw-away database fixture (Requirement 18.10, 1.4–1.6).
- Example tests for the trivial count aggregations (`total_rooms`, `pending_applications`, `open_complaints`) and for the allowed-value edge cases (`status` query param, `AttendanceRecordIn.status`, `HostelApplicationReviewIn.status`), following the existing `test_allowed_values_property.py` pattern.
- `test_seed.py` extended to assert the new seed facts from Requirement 19 (published/unpublished marks, announcement visibility mix, attendance status mix, application status mix with a rejection reason, bed availability mix, complaint status mix), and that a second run creates no duplicate rows.

**Property-based tests** (Hypothesis, already a dependency per `backend/.hypothesis/`, minimum 100 examples per test via `@settings(max_examples=100)`, each tagged with a comment `# Feature: dashboards, Property N: <text>` referencing the property above):
- Properties 1, 3, 4, 5, 6, 7, 8, 9, 11, 12, 13, 14, 16, 17, 18, 19 are implemented as pure-function/service-layer tests where possible (generating in-memory lists of dataclasses/ORM-like rows and calling the aggregation function directly), which keeps them fast and DB-independent; Properties 2, 10, 15 and the atomicity halves of 11/12/16/18/19 that depend on "nothing was written" require the `db_session`/`client` fixtures and run against the real schema (still with Hypothesis driving the input shapes, `max_examples` lowered to the 20–30 range used by `test_property_student_ownership.py` to keep DB-backed property tests fast, consistent with existing db-auth property tests).
- Property 1 (`attendance_percentage`) is a pure function test with generators `st.integers(min_value=0, max_value=10_000)` for `total` and `st.integers(min_value=0)` filtered/mapped to `present <= total`.
- Properties 3, 4, 5, 9, 14 generate random lists of lightweight record dataclasses (mark/announcement/application/attendance/enrollment shapes) with Hypothesis strategies for the varying fields (`is_published`, `course_id` membership, `submitted_at`, `status`), feed them into the pure selection function, and assert the filter/limit/order invariants.
- Properties 11, 12, 16, 17, 18, 19 use the `client`/`db_session` fixtures: Hypothesis generates the request payload (status pairs, reason strings, review bodies) and the test asserts both the HTTP response and the resulting DB rows.
- Properties 2, 10, 15 reuse the pattern already established by `test_property_student_ownership.py` and `test_property_hash_not_disclosed.py` in the db-auth spec — generate random alternate identifiers/payload positions and assert the response never reflects anyone but the caller, respectively never contains a disallowed field name/value.

**Not covered by PBT** (per the Testing Strategy Requirements — UI rendering, simple CRUD, and routing/config are not property-tested):
- `DashboardCard`, `StatCard`, `DataTable`, `Sidebar` — Vitest + React Testing Library example tests: render with representative props, assert header/row/empty-state/active-link output.
- Loading/error state behavior (Requirement 13) and sidebar/routing/responsive layout (Requirement 14) — Vitest example tests simulating success, 5xx, 403 and 401 responses, and route-matching assertions; responsive breakpoints are verified by asserting the Tailwind classes applied rather than real viewport rendering.
- Page-level integration (Requirements 15–17) — Vitest example tests per page with a mocked `api` module, covering the specific scenarios named in the requirements (no results, no application, rejected reason shown, preselected status, disabled Save button while saving).
