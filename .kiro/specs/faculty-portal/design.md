# Design Document

## Overview

The Faculty Portal spec adds the missing faculty features on top of the db-auth, student-portal and dashboards specs: class list, attendance summary and date list, past-date correction, marks entry and publishing, course announcements, a teaching timetable and a student performance view. It also adds five frontend pages, extends the Mark Attendance page, and adds one Alembic migration, two service modules and seed data.

Key design points:

- **No new authorization mechanism.** Every course-scoped endpoint depends on the existing `get_assigned_course` (404 unknown course, 403 other faculty's course). `/faculty/me/...` endpoints depend on `get_current_faculty`. The faculty identity always comes from the JWT.
- **One place per rule.** Marks totals, percentage and grade live in `app/services/marks.py` (wrapping `course_percentage` and `calculate_grade`). Performance classification lives in `app/services/performance.py`. Attendance percentage stays in `app/services/attendance.py`. Routers only call these functions.
- **Validate, then write, then commit once.** Marks entry and publishing each run in one transaction, so a failed request leaves no partial change.
- **The database backs the rules.** A unique constraint on `(student_id, course_id, assessment_type)` and check constraints on `marks` make marks entry idempotent and keep invalid values out even if application code is bypassed.
- **Performance view is read-only decision support.** It runs `SELECT` statements only.

### Research findings that shaped the design

Findings come from the existing code base, not external sources.

| Finding | Effect on design |
|---|---|
| `get_assigned_course` and `get_current_faculty` already exist in `app/core/deps.py`. | Reused unchanged. No new guard. |
| `POST /courses/{id}/attendance` already upserts and rejects future dates, so past-date correction already works. | Requirement 6 needs no new write code. The design only adds the roster/dates/summary reads and tests. |
| `list_timetable` in `services/students.py` already orders by weekday using a `case()` over `DAYS_OF_WEEK`. | The faculty timetable reuses `DAYS_OF_WEEK` and the same ordering expression. |
| `build_results` already filters `is_published` and joins `Enrollment`, and `select_latest_announcements` already works from enrolled course ids. | Requirements 9.7, 9.8, 10.5 and 10.6 need no student-side change. Tests prove them. |
| `schemas/dashboards.py` defines `Percentage` (serialises as a two-decimal string) and `_Out`. | New response schemas reuse both. |
| `database.py` sets the constraint naming convention `ck_%(table_name)s_%(constraint_name)s`. | Constraint names are declared as `assessment_type_allowed` and `score_range` in the model, giving `ck_marks_assessment_type_allowed` and `ck_marks_score_range`. Migrations use `op.f(...)` with the full name, as `0003` does. |
| The `students` table has **no `semester` column**, but Requirement 3.2 returns a semester. | See "Requirements gap" below. |
| The seed marks use types `quiz`, `midterm`, `assignment` and keep scores within max. | The new constraints apply to existing seeded rows without modifying them (Requirement 2.7). The seed has no `final` mark and no student with low marks, so it needs additions. |

### Requirements gap to confirm

Requirement 3.2 requires `semester` in the class list, and no `students.semester` column exists. Requirement 2 lists only `marks` constraints. This design resolves the gap by adding a nullable `students.semester` column (SmallInteger, check 1 to 12) in the same migration `0004`, and seeding it. If you prefer not to change `students`, the alternative is to drop `semester` from Requirement 3.2. Please confirm one of the two before implementation.

## Architecture

```mermaid
flowchart LR
    subgraph Frontend
        P[Faculty pages] --> A[api.js Axios + JWT]
    end
    A --> R
    subgraph Backend
        R[Routers: courses, marks, announcements, faculty]
        R --> D[deps: get_current_faculty / get_assigned_course]
        R --> S1[services/marks.py]
        R --> S2[services/performance.py]
        R --> S3[services/attendance.py]
        R --> S4[services/faculty_courses.py]
        S1 --> G[services/grade.py]
        S4 --> S1
        S4 --> S2
        S4 --> S3
        S1 --> DB[(PostgreSQL)]
        S4 --> DB
    end
```

### Request flow for a protected course endpoint

```mermaid
sequenceDiagram
    participant C as Client
    participant R as Router
    participant D as get_assigned_course
    participant S as Service
    participant DB as DB
    C->>R: request + Bearer JWT
    R->>D: resolve course_id
    D-->>C: 401 / 403 role / 404 profile or course / 403 other faculty
    D->>R: Course
    R->>S: validate, then write or read
    S->>DB: one transaction
    S-->>R: result
    R-->>C: 200 / 201 or 422
```

### Endpoint map

| Method and path | Router file | Guard | Req |
|---|---|---|---|
| GET `/courses/{id}/students` | `courses.py` | `get_assigned_course` | 3 |
| GET `/courses/{id}/attendance/summary` | `courses.py` | `get_assigned_course` | 4 |
| GET `/courses/{id}/attendance/dates` | `courses.py` | `get_assigned_course` | 5 |
| POST `/courses/{id}/attendance` (existing) | `courses.py` | `get_assigned_course` | 6 |
| GET and POST `/courses/{id}/marks` | `marks.py` | `get_assigned_course` | 7, 8 |
| PATCH `/courses/{id}/marks/publish` | `marks.py` | `get_assigned_course` | 9 |
| GET and POST `/courses/{id}/announcements` | `announcements.py` | `get_assigned_course` | 10 |
| GET `/courses/{id}/performance` | `courses.py` | `get_assigned_course` | 13 |
| GET `/faculty/me/timetable` | `faculty.py` | `get_current_faculty` | 11 |

All paths are under `/api/v1`. `main.py` registers the two new routers (`marks`, `announcements`) with the existing loop. The static path `/marks/publish` has a different method from `/marks`, so there is no route clash. `/attendance/summary` and `/attendance/dates` are distinct from `/attendance`.

### Design decisions

1. **New routers `marks.py` and `announcements.py`** follow the router list in `structure.md`. Class list, attendance summary/dates and performance stay in `courses.py` because they are course read models next to the existing attendance endpoints.
2. **Database-level constraints in addition to Pydantic validation.** Pydantic gives clear 422 responses. The constraints protect integrity against concurrent requests and future code paths. If a concurrent insert violates the unique constraint, the service catches `IntegrityError`, rolls back, and returns 409 with a plain message.
3. **Decimal everywhere for marks.** `score` and `max_score` are `Decimal` with two decimal places, matching `Numeric(6, 2)`. No floats.
4. **`semester` comes from `students.semester`** (see gap above).
5. **Performance statuses are plain strings** (`Normal`, `Needs Attention`, `At Risk`) defined once as a `Literal` type and constants in `services/performance.py`.

## Components and Interfaces

### Backend

#### `app/services/performance.py` (new, Requirement 12)

```python
AT_RISK_ATTENDANCE_BELOW = Decimal("75")
NEEDS_ATTENTION_ATTENDANCE_BELOW = Decimal("80")
AT_RISK_MARKS_BELOW = Decimal("50")
NEEDS_ATTENTION_MARKS_BELOW = Decimal("60")

PerformanceStatus = Literal["Normal", "Needs Attention", "At Risk"]

def classify_performance(
    attendance_pct: Decimal | None, marks_pct: Decimal | None
) -> PerformanceStatus:
    """At Risk: attendance < 75 or marks < 50.
    Needs Attention (not At Risk): 75 <= attendance < 80 or 50 <= marks < 60.
    Normal otherwise. A None input is not evaluated."""
```

Pure function, no I/O. Rule order: At Risk check first, then Needs Attention, else Normal.

#### `app/services/marks.py` (new, Requirement 8)

```python
@dataclass(frozen=True)
class MarksSummary:
    total_score: Decimal
    total_max_score: Decimal
    percentage: Decimal
    grade: str

def summarize_marks(marks: Iterable[Mark | tuple[Decimal, Decimal]]) -> MarksSummary
```

It sums `score` and `max_score`, calls `course_percentage` for the percentage, and `calculate_grade` for the grade. No grade or percentage arithmetic is duplicated. With no marks it returns `0, 0, 0.00, "F"`. `build_results` in `students.py` keeps its current code (out of scope to refactor).

#### `app/services/faculty_courses.py` (new)

Query helpers called by the routers. Each takes `db` and the already-authorized `Course`.

| Function | Purpose | Req |
|---|---|---|
| `list_class(db, course)` | Enrolled students joined to `User` and `Student`, ordered by `roll_number, id`. | 3 |
| `attendance_summary(db, course)` | Loads attendance rows grouped by student, calls `summarize` per student, counts distinct dates for `total_classes_held`. | 4 |
| `attendance_dates(db, course)` | Group by `attendance_date` with `count` filtered by status, ordered newest first. | 5 |
| `list_course_marks(db, course)` | Per-student mark lists plus `summarize_marks`. | 8 |
| `save_marks(db, course, payload)` | Validate enrolment, upsert in one transaction. | 7 |
| `publish_marks(db, course, assessment_type)` | Single `UPDATE ... RETURNING`. | 9 |
| `create_course_announcement(db, course, user, payload)` and `list_course_announcements(db, course)` | Announcements. | 10 |
| `list_teaching_timetable(db, faculty)` | Slots of the faculty's courses. | 11 |
| `course_performance(db, course, status_filter)` | Combines attendance and marks per student, calls `classify_performance`. | 13 |

Details:

- **Attendance summary.** Students with no rows get `0/0/0/0` and `0.00` through `summarize([])`. `total_classes_held = COUNT(DISTINCT attendance_date)` for the course. Percentages come only from `summarize`, which calls `attendance_percentage`.
- **Marks entry (`save_marks`).**
  1. Pydantic has already validated shape, ranges, `score <= max_score` and the assessment type.
  2. Reject duplicate `student_id` and non-enrolled students with 422, before any write (same pattern as the existing attendance endpoint).
  3. Load existing marks for `(course, assessment_type, student_ids)`.
  4. For each record: update `score` and `max_score` on an existing row (keeps `is_published` and `published_at`), or insert with `is_published=False`, `published_at=None`.
  5. One `commit()`. On `IntegrityError`: rollback and return 409.
- **Publishing.** `UPDATE marks SET is_published = true, published_at = now() WHERE course_id = :id AND is_published = false [AND assessment_type = :t] RETURNING id`. The count of returned rows is `published_count`. Already-published rows are not matched, so their `published_at` stays and a second call returns 0.
- **Performance.** For each enrolled student:
  - `attendance_pct = None` if the student has no attendance rows, else `summarize(rows).percentage`.
  - `average_marks_percentage = None` if the student has no marks, else `summarize_marks(marks).percentage` (published and unpublished).
  - `status = classify_performance(attendance_pct, average_marks_percentage)`.
  - The status filter is applied after classification. No write occurs.
- **Timetable.** Same `case()` weekday expression as the student timetable. `DAYS_OF_WEEK` is imported from `services/students.py`. Filter: `Course.faculty_id == faculty.id`.

#### Schemas (new files `schemas/faculty_courses.py`, `schemas/marks.py`, `schemas/announcements.py`)

All response schemas extend `_Out` and list only the fields named in the requirements, so `password_hash` and other fields cannot appear (Requirement 1.8). Request schemas forbid extra fields.

```python
AssessmentType = Literal["quiz", "assignment", "midterm", "final"]
Marks2dp = Annotated[Decimal, Field(max_digits=6, decimal_places=2)]

class MarkRecordIn(BaseModel):          # extra="forbid"
    student_id: int
    score: Annotated[Decimal, Field(ge=0, decimal_places=2)]

class MarksUpsertIn(BaseModel):         # extra="forbid"
    assessment_type: AssessmentType
    max_score: Annotated[Decimal, Field(gt=0, le=1000, decimal_places=2)]
    records: list[MarkRecordIn] = Field(min_length=1)
    # model_validator: every score <= max_score, else ValueError -> 422

class MarksPublishIn(BaseModel):        # extra="forbid"
    assessment_type: AssessmentType | None = None

class CourseAnnouncementIn(BaseModel):  # extra="forbid" (rejects course_id)
    title: str   # trimmed, 1..200
    body: str    # trimmed, 1..5000
```

Response shapes:

| Schema | Fields |
|---|---|
| `ClassListEntry` | `student_id, roll_number, full_name, email, program, semester` |
| `AttendanceSummaryOut` | `course_id, total_classes_held, students[{student_id, roll_number, full_name, present_count, absent_count, leave_count, total_classes, attendance_percentage}]` |
| `AttendanceDateOut` | `attendance_date, present_count, absent_count, leave_count` |
| `MarksUpsertOut` | `course_id, assessment_type, created_count, updated_count, records[{student_id, score, max_score, is_published}]` |
| `CourseMarksOut` | `course_id, students[{student_id, roll_number, full_name, marks[{assessment_type, score, max_score, is_published, published_at}], total_score, total_max_score, percentage, grade}]` |
| `MarksPublishOut` | `course_id, published_count` |
| `CourseAnnouncementOut` | `id, course_id, title, body, created_at, posted_by_user_id` |
| `FacultySlotOut` | `slot_id, course_id, course_code, course_title, day_of_week, start_time, end_time` |
| `PerformanceOut` | `course_id, students[{student_id, roll_number, full_name, attendance_percentage \| null, average_marks_percentage \| null, status}]` |

The `status` query parameter of the performance endpoint is typed `PerformanceStatus | None`, so FastAPI returns 422 for an unknown value (Requirement 13.8). Announcement creation returns 201.

#### Frontend

| File | Change |
|---|---|
| `config/sidebarItems.js` | `faculty` list becomes Dashboard, Courses, Mark Attendance, Marks, Announcements, Timetable, Insights, with paths `/faculty/...`. |
| `App.jsx` | Add routes `courses`, `marks`, `announcements`, `timetable`, `insights` inside the existing `/faculty` group (already wrapped by `ProtectedRoute allowedRoles={['faculty']}`). |
| `components/StatusBadge.jsx` | Add style entries for `Normal`, `Needs Attention`, `At Risk`. The existing label formatter already leaves these labels readable. |
| `components/CourseSelect.jsx` (new) | Shared course dropdown fed by `/faculty/me/courses`, used by all five pages that choose a course. |
| `pages/faculty/Courses.jsx` | Course list, then class list in `DataTable` for the selected course (Req 14.3). |
| `pages/faculty/MarkAttendance.jsx` | Add dates list (`/attendance/dates`) to pick a past date, and a summary table with percentages (`/attendance/summary`). Roster load and save stay as they are (Req 14.4, 14.5). |
| `pages/faculty/Marks.jsx` | Course, assessment type and total marks inputs; one score input per student, prefilled from the existing marks of the chosen type. Client validation blocks `score < 0` or `score > max_score` with a field error and no request (14.9). Save calls POST. A results table shows total, percentage, grade and published state (14.7). "Publish selected type" and "Publish all" send PATCH and show the published count (14.8). |
| `pages/faculty/Announcements.jsx` | List plus create form for the selected course. |
| `pages/faculty/Timetable.jsx` | Slots grouped by day, in weekday order. |
| `pages/faculty/Insights.jsx` | Table with attendance %, average marks %, `StatusBadge`, and a status filter (14.12). |

All pages use `useApiResource` and `ResourceState` for loading, error, 401 and 403 behaviour. Write actions follow the pattern already in `MarkAttendance.jsx`: a `saving` flag disables the button, the API `detail` is displayed on failure, entered values are kept, and a success message shows on success (14.13 to 14.16).

## Data Models

### Migration `0004_faculty_portal.py`

`down_revision = "0003"`.

Upgrade:

```python
op.create_unique_constraint(
    "uq_marks_student_course_assessment", "marks",
    ["student_id", "course_id", "assessment_type"])
op.create_check_constraint(
    op.f("ck_marks_assessment_type_allowed"), "marks",
    "assessment_type IN ('quiz', 'assignment', 'midterm', 'final')")
op.create_check_constraint(
    op.f("ck_marks_score_range"), "marks",
    "score >= 0 AND max_score > 0 AND score <= max_score")
# gap resolution (pending confirmation)
op.add_column("students", sa.Column("semester", sa.SmallInteger(), nullable=True))
op.create_check_constraint(
    op.f("ck_students_semester_range"), "students",
    "semester IS NULL OR (semester BETWEEN 1 AND 12)")
```

Downgrade drops the added check constraints, the unique constraint and the column, in reverse order. No existing row is changed, so seeded data applies cleanly (Requirement 2.7). `sa.UniqueConstraint` is given an explicit name because the project naming convention would otherwise name it `uq_marks_student_id`.

### Model changes

- `Mark.__table_args__` declares `UniqueConstraint("student_id", "course_id", "assessment_type", name="uq_marks_student_course_assessment")`, `CheckConstraint(..., name="assessment_type_allowed")` and `CheckConstraint(..., name="score_range")`, matching the migration names (Requirement 2.6).
- `Student.semester: Mapped[int | None]` with `CheckConstraint(name="semester_range")`.

No other table changes. `announcements` and `timetable_slots` are used as they are.

### Entity relationships used

```mermaid
erDiagram
    users ||--o| faculty : user_id
    faculty ||--o{ courses : faculty_id
    courses ||--o{ enrollments : course_id
    students ||--o{ enrollments : student_id
    courses ||--o{ marks : "unique(student, course, type)"
    students ||--o{ marks : student_id
    courses ||--o{ attendance : course_id
    courses ||--o{ timetable_slots : course_id
    courses ||--o{ announcements : "course_id nullable"
```

### Seed additions (`seed.py`, Requirement 16)

All idempotent through the existing `_get_or_create` helper, fictional data only.

- Set `students.semester` for the demo students.
- Add one `final` mark for the first student in the first course, left unpublished. Quiz and midterm are already published and assignments unpublished, so the first course has every type, with both published and unpublished marks.
- Overwrite scores in the first faculty course so statuses are guaranteed. Marks are scored out of 50 total (quiz 10, midterm 30, assignment 10).
  - Student 2: 3 + 9 + 3 = 15 of 50, 30 percent, **At Risk**.
  - Student 3: 5 + 16 + 5 = 26 of 50, 52 percent, **Needs Attention**.
  - Every other student in that course keeps a floor of 70 percent through `max(score, 0.7 * max_score)`, **Normal**. Seeded attendance in that course is 80 percent for everyone, which is Normal.
- Course announcements (one per course) and two timetable slots per course already exist. The seed test is extended to assert them (Requirement 16.3).
- `test_seed.py` is extended to assert one student per status and no duplicates after a second run.

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system-essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

Redundancy review: the prework produced these candidate groups. 13.3 (performance uses the services) is merged into Property 10. 12.9 (determinism) and 12.8 (At Risk iff) are merged into Property 2 because an oracle comparison implies both. 8.8 (percentage bounds) is merged into Property 1. 9.9 (other courses unchanged) is merged into Property 7. Access-control criteria (Requirement 1) are endpoint matrix examples, not properties.

### Property 1: Marks summary consistency

*For any* list of marks with `0 <= score <= max_score` and `max_score > 0`, `summarize_marks` SHALL return `total_score` equal to the sum of scores, `total_max_score` equal to the sum of max scores, `percentage` equal to `course_percentage` of the pairs, `grade` equal to `calculate_grade(percentage)`, and `percentage` between 0.00 and 100.00 inclusive. For an empty list it SHALL return 0, 0, 0.00 and `F`.

**Validates: Requirements 8.3, 8.4, 8.5, 8.6, 8.8**

### Property 2: Performance classification matches the rule

*For any* attendance percentage and marks percentage, each either null or a value between 0 and 100, `classify_performance` SHALL return `At Risk` if and only if a non-null attendance is below 75 or a non-null marks percentage is below 50. Otherwise it SHALL return `Needs Attention` if and only if a non-null attendance is in [75, 80) or a non-null marks percentage is in [50, 60). Otherwise it SHALL return `Normal`. Calling it twice with the same inputs SHALL return the same status.

**Validates: Requirements 12.1, 12.2, 12.3, 12.4, 12.5, 12.8, 12.9**

### Property 3: Attendance summary consistency

*For any* set of attendance records of a course, every summary entry SHALL satisfy `total_classes = present_count + absent_count + leave_count`, `attendance_percentage = attendance_percentage(present_count, total_classes)`, and `total_classes_held` SHALL equal the number of distinct attendance dates. A student with no records SHALL have all counts 0 and percentage 0.00.

**Validates: Requirements 4.2, 4.3, 4.4, 4.5**

### Property 4: Attendance dates list

*For any* set of attendance records of a course, the dates endpoint SHALL return each distinct date exactly once, ordered newest first, and the per-date counts SHALL sum, over all dates, to the number of records of the course by status.

**Validates: Requirements 5.1, 5.2**

### Property 5: Attendance correction keeps one row and the last status

*For any* enrolled student, past date and sequence of statuses posted for that student and date, the course SHALL contain exactly one attendance row for that student and date, its status SHALL equal the last status posted, records of unlisted students SHALL be unchanged, and the summary percentage SHALL equal the percentage computed from the stored rows.

**Validates: Requirements 6.1, 6.2, 6.4**

### Property 6: Marks entry is idempotent and the last values win

*For any* valid marks payload, sending it once or twice SHALL leave identical stored rows (one per student, course and assessment type). *For any* two valid payloads for the same course and type, after sending both the stored scores SHALL equal the second payload's values. New rows SHALL be unpublished with null `published_at`, and updating an existing row SHALL keep its `is_published` and `published_at`.

**Validates: Requirements 7.1, 7.2, 7.3, 7.4, 7.5, 7.6**

### Property 7: Invalid marks requests store nothing

*For any* marks request that has a score above `max_score`, a negative score, `max_score <= 0` or above 1000, a value with more than two decimal places, an unknown assessment type, an empty records list, a duplicated student, or a student not enrolled in the course (including requests that also contain valid records), the response SHALL be 422 and the `marks` table SHALL be unchanged.

**Validates: Requirements 7.7, 7.8, 7.9, 7.10, 7.11, 7.12, 7.13**

### Property 8: Publishing publishes exactly the matching unpublished marks

*For any* set of marks across courses with random published flags, and any optional assessment type filter, a publish request on one course SHALL set `is_published` and `published_at` on exactly the unpublished marks of that course matching the filter and return their count. Already published marks and marks of other courses SHALL be unchanged. A second identical request SHALL return 0 and leave all rows unchanged.

**Validates: Requirements 9.1, 9.2, 9.3, 9.4, 9.5, 9.9**

### Property 9: Student results show exactly the published marks of enrolled courses

*For any* set of marks with random published flags, a student's Results response SHALL contain exactly the published marks of that student's enrolled courses, and no mark of another student.

**Validates: Requirements 9.7, 9.8**

### Property 10: Performance view agrees with the services

*For any* course data of attendance rows and marks, each performance entry SHALL have `attendance_percentage` null if and only if the student has no attendance rows, `average_marks_percentage` null if and only if the student has no marks, the percentages equal to the Attendance_Service and Marks_Service results, and `status` equal to `classify_performance` of those two values. *For any* status filter, the response SHALL contain exactly the entries having that status, in roll number order, and no data SHALL change.

**Validates: Requirements 13.2, 13.3, 13.4, 13.5, 13.6, 13.7, 13.9, 13.10**

### Property 11: Announcement text validation

*For any* title and body strings, creation SHALL succeed if and only if both are non-empty after trimming whitespace, the title is at most 200 characters and the body at most 5000 characters. A failed request SHALL create no announcement.

**Validates: Requirements 10.2, 10.3**

## Error Handling

| Condition | Status | Source |
|---|---|---|
| Missing, invalid or expired token | 401 | `get_current_user` |
| Role other than `faculty` | 403 | `require_role("faculty")` |
| Faculty user without `faculty` row | 404 | `get_current_faculty` |
| Unknown course id | 404 | `get_assigned_course` |
| Course of another faculty member | 403, no data changed | `get_assigned_course` |
| Pydantic failure (ranges, decimals, empty records, text length, assessment type, unknown extra field such as `course_id`, bad status filter) | 422 | Pydantic and FastAPI |
| Duplicate student or non-enrolled student in marks request | 422 with a plain detail | Service, before any write |
| Future attendance date | 422 | Existing schema validator |
| Unique constraint violated by a concurrent marks insert | 409, transaction rolled back | `IntegrityError` handler |

Errors return a `detail` string or Pydantic's list, never a stack trace. All routes are read-only except marks entry, publish, announcement creation and attendance upsert, and each write path validates fully before the first write and commits once. The frontend shows the `detail` text, keeps entered values, and shows the permission message for 403 without rendering response data.

## Testing Strategy

### Approach

Property-based testing applies to the pure services and to the data rules (Properties 1 to 11). The HTTP wiring, access control, UI and seed checks are example-based, because they do not vary meaningfully with input.

- **Library:** `hypothesis` (already used in `backend/tests/test_property_*.py`). Frontend uses Vitest with Testing Library (already in use).
- **Iterations:** at least 100 per property test. DB-backed properties use the rollback `db_session` fixture and `HYPOTHESIS` settings with `deadline=None`. If a DB-backed property is too slow at 100 examples, the logic is moved into a pure helper and tested there.
- **Tagging:** each property test carries a comment `Feature: faculty-portal, Property N: <title>`. Each property is implemented by a single test.
- **Environment:** pytest inside `backend/venv` (Python 3.13), against the `_test` database. Tests refuse to run against Neon, as `conftest.py` already enforces.

### Property tests (backend)

| File | Properties |
|---|---|
| `test_property_marks_service.py` | 1 |
| `test_property_performance_service.py` | 2 (oracle written independently from the thresholds) |
| `test_property_faculty_attendance.py` | 3, 4, 5 |
| `test_property_marks_entry.py` | 6, 7 |
| `test_property_marks_publish.py` | 8, 9 |
| `test_property_faculty_performance.py` | 10 |
| `test_property_course_announcements.py` | 11 (schema-level, no DB needed) |

### Example and integration tests (backend)

- **Endpoint matrix** (`test_faculty_portal_endpoints.py`), parametrized over every new endpoint: success for the owning faculty, 401 without token, 403 for student and hostel_admin, 403 for a faculty member of another course with a check that no row was created, changed or published, and 404 for an unknown course (Req 15.1 to 15.4).
- **Response shape:** exact key sets, no `password_hash` (Req 1.8).
- **Class list:** ordering, exclusion of non-enrolled students, empty course (Req 3).
- **Marks:** each validation failure as a named example (Req 15.5), second-entry-wins (15.6), unpublished until published, visible only to enrolled students, second publish returns 0 (15.7).
- **`test_marks_service.py`:** no marks, a published and unpublished mix, a rounding case, grade boundaries at 50, 60, 70 and 85 (Req 15.8).
- **`test_performance_service.py`:** boundaries 74.99, 75, 79.99, 80, 49.99, 50, 59.99, 60 and null inputs (Req 15.9).
- **Announcements:** visible to an enrolled student and hidden from a student of another course; `course_id` in the body gives 422 (Req 10.5 to 10.7, 15.10).
- **Timetable:** only the caller's courses, ordered by weekday then start time (Req 15.11).
- **Performance endpoint:** seeded students give the expected status; unknown filter returns 422 (Req 15.12).
- **Attendance correction:** record updated, no second row, summary percentage changes (Req 15.13).
- **Migration:** extend `test_migrations.py` to upgrade to `0004`, check the three constraints reject bad inserts, confirm seeded rows survive, and downgrade cleanly (Req 2, 15.14).
- **Seed:** `test_seed.py` asserts every assessment type with a published and an unpublished mark, one student per status through `classify_performance`, announcements and slots present, and no duplicates after running twice (Req 16).

### Frontend tests (Vitest, example-based)

UI rendering is not suited to property tests. Per page: loading indicator, error state, 403 message with no data rendered, success message after save, disabled button while pending, and entered values kept after a failed save. Page-specific cases:

- Marks: a score above total or below 0 shows a field error and sends no request.
- Insights: the status filter narrows the table.
- Timetable: slots are grouped by day.
- Sidebar and routes: faculty list order matches Requirement 14.1.
- StatusBadge: renders the three performance statuses.

### Manual end-to-end check

Log in as `faculty1@cms.example.test`, then walk through Courses, Mark Attendance (correct a past date), Marks (enter, publish), Announcements, Timetable and Insights. Then log in as a seeded student and confirm the published marks and the new announcement appear.
