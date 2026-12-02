# Implementation Plan: Student Portal

## Overview

Complete the Student Portal on top of the finished db-auth and dashboards specs. Backend work comes first (migration `0003`, grade service, schemas, services, routes, seed, pytest and Hypothesis tests). Frontend work follows (StatusBadge, seven pages, sidebar, routes, Vitest tests).

Rules that apply to every task:
- Run all backend commands inside `backend/venv` (Python 3.13): `.\venv\Scripts\activate` from `backend/`, then `pytest`, `alembic`, `pip`. Do not create another virtual environment.
- Run frontend tests once with `npx vitest --run` (or `npm run test`). Do not start watch mode or dev servers.
- Every endpoint depends on `require_role("student")` and `get_current_student`. No endpoint accepts a student identifier in the path, query or body.
- Schema changes go through Alembic. Seed data is fictional only.
- Reuse the existing helpers in `backend/app/services/dashboards.py` (`select_latest_application`, `select_latest_announcements`, enrolled-course lookup) instead of duplicating queries. Reuse the `Percentage` type from `backend/app/schemas/dashboards.py`.
- Work on branch `spec/student-portal`, with small commits.

## Tasks

- [x] 1. Schema changes: contact details, hostel preferences, complaint timestamps
  - [x] 1.1 Create Alembic migration `0003`
    - Add `backend/alembic/versions/0003_student_portal.py` with `down_revision = "0002"`
    - Upgrade adds `students.phone` (String 20, nullable), `students.address` (String 255, nullable), `hostel_applications.preferred_room_type` (String 10, NOT NULL, `server_default="double"`) with check constraint `ck_hostel_applications_preferred_room_type` (`single`, `double`, `shared`), `hostel_applications.special_requirements` (Text, nullable), partial unique index `uq_hostel_applications_active_student_id` on `student_id` where `status IN ('pending','approved')`, and `complaints.created_at` (DateTime timezone=True, NOT NULL, `server_default=sa.func.now()`)
    - Downgrade removes the index, constraint and every added column in reverse order and changes nothing else
    - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 1.7_

  - [x] 1.2 Update the `Student`, `HostelApplication` and `Complaint` models
    - `backend/app/models/student.py`: add `phone` and `address`
    - `backend/app/models/hostel_application.py`: add `preferred_room_type`, `special_requirements`, the room type `CheckConstraint` and the partial unique `Index` with `postgresql_where`
    - `backend/app/models/complaint.py`: add `created_at` with `server_default=func.now()`
    - Names, types and defaults must match the migration
    - _Requirements: 1.8_

  - [x] 1.3 Update the ER diagram
    - In `docs/diagrams/er-diagram.md` add the new columns to `students`, `hostel_applications` and `complaints`, and note the partial unique index under the constraints section
    - _Requirements: 1.9_

  - [x] 1.4 Extend migration tests for revision `0003`
    - Extend `backend/tests/test_migrations.py` using the existing throw-away database setup
    - Assert upgrade adds every column, constraint and index, existing `hostel_applications` rows get `preferred_room_type` `double`, existing `complaints` rows get a `created_at`, and downgrade removes only the added objects
    - _Requirements: 1.6, 1.7, 19.12_

- [x] 2. Grade service
  - [x] 2.1 Implement `backend/app/services/grade.py`
    - `calculate_grade(percentage: Decimal) -> str` with thresholds 85.00 A, 70.00 B, 60.00 C, 50.00 D, otherwise F
    - `course_percentage(pairs) -> Decimal`: sum of scores over sum of max scores times 100, `ROUND_HALF_UP` to 2 decimals, `Decimal("0.00")` when the sum of max scores is 0
    - This is the only place a grade or course percentage is computed
    - _Requirements: 6.1, 6.2, 6.3, 6.4_

  - [x] 2.2 Write unit tests for the grade service
    - Create `backend/tests/test_grade_service.py`
    - Test `calculate_grade` at 85.00, 84.99, 70.00, 69.99, 60.00, 59.99, 50.00, 49.99, and `course_percentage` with a zero max score and a rounding case
    - _Requirements: 6.1, 6.3, 19.11_

  - [x] 2.3 Write property tests for the grade service
    - Create `backend/tests/test_property_grade_service.py` with Hypothesis, `max_examples=100`, pure functions, no database
    - **Property 6: Course percentage formula**
    - **Property 7: Grade calculation is total and monotonic**
    - **Validates: Requirements 6.1, 6.2, 6.3, 6.5**

- [x] 3. Checkpoint - Schema and grade service
  - Run `pytest` inside `backend/venv`. Ensure all tests pass, ask the user if questions arise.

- [x] 4. Schemas and services
  - [x] 4.1 Create `backend/app/schemas/students.py`
    - Response models: `StudentProfileOut`, `EnrolledCourseOut`, `TimetableSlotOut`, `PublishedResultOut`, `CourseResultsOut`, `ResultsOut`, `AnnouncementOut`, `HostelApplicationView`, `HostelAllocationView`, `HostelMeOut`, `ComplaintOut`
    - Request models with `extra="forbid"`: `StudentProfilePatch` (trim, empty to None, phone matches `^\+?\d{7,15}$`, address at most 255 characters, at least one of `phone` or `address` present), `HostelApplicationCreate` (`Literal["single","double","shared"]`, trimmed `special_requirements` at most 500 characters, empty to None), `ComplaintCreate` (trimmed `description`, 1 to 1000 characters)
    - Response models use `from_attributes=True, extra="ignore"` and the existing `Percentage` type
    - _Requirements: 2.1, 2.2, 2.3, 3.4, 3.5, 3.6, 3.7, 4.2, 4.6, 5.2, 7.2, 7.3, 8.2, 8.8, 9.3, 9.7, 9.8, 10.2, 10.4, 11.4, 11.5, 11.6, 12.2, 13.4_

  - [x] 4.2 Implement read services in `backend/app/services/students.py`
    - `list_enrolled_courses` (ordered by code, with faculty full name only), `list_timetable` (ordered Monday to Sunday, start time, slot id), `build_results` (Published_Results only, totals and percentage via `course_percentage`, grade via `calculate_grade`, courses ordered by code, results by `published_at` then `id`, courses with no published result omitted), `list_announcements(db, student, limit)`, `build_hostel_view` (Latest_Application, `remarks` only when rejected, Active_Allocation with room number and bed label, `can_apply`), `list_complaints` (ordered by `created_at` desc then `id` desc)
    - Give `select_latest_announcements` in `dashboards.py` an optional `limit: int | None` parameter with no behavior change for existing callers
    - Every query filters by the student derived from the JWT
    - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.5, 5.1, 5.3, 5.4, 5.5, 6.4, 7.1, 7.4, 7.5, 7.6, 7.7, 7.8, 7.9, 8.1, 8.3, 8.4, 8.5, 8.6, 10.1, 10.2, 10.3, 10.4, 10.5, 10.6, 10.7, 12.1, 12.3, 12.4, 12.5, 13.2_

  - [x] 4.3 Implement write services in `backend/app/services/students.py`
    - `update_contact_details(db, student, payload)`: updates only fields present in `model_fields_set`, stores trimmed values, empty to null
    - `create_hostel_application(db, student, payload)`: pre-check for an Active_Application, insert with status `pending`, catch the partial unique index `IntegrityError` and return 409 so concurrent requests produce one active row
    - `create_complaint(db, student, payload)`: 409 with a detail stating a hostel allocation is required when there is no Active_Allocation, otherwise insert with status `open`
    - _Requirements: 3.1, 3.2, 3.3, 3.8, 9.1, 9.2, 9.4, 9.5, 9.6, 11.1, 11.2, 11.3, 11.7_

- [x] 5. Student routes
  - [x] 5.1 Profile routes in `backend/app/routers/students.py`
    - Update `GET /api/v1/students/me` to return `phone` and `address` through `StudentProfileOut`, never `password_hash`
    - Add `PATCH /api/v1/students/me` with `StudentProfilePatch`, returning 200 with the updated profile
    - Guard with `require_role("student")` and `get_current_student`
    - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5, 2.6, 3.1, 3.4, 3.5, 3.7, 3.9, 3.10, 13.1_

  - [x] 5.2 Read routes in `backend/app/routers/students.py`
    - Add `GET /me/courses`, `/me/timetable`, `/me/results`, `/me/announcements` (`limit: int = Query(50, ge=1, le=100)`), `/me/hostel` and `/me/complaints`
    - Guard each with `require_role("student")` and `get_current_student`, accept no identifier
    - _Requirements: 4.1, 4.7, 4.8, 5.1, 5.6, 5.7, 7.1, 7.10, 7.11, 8.1, 8.5, 8.6, 8.7, 8.9, 8.10, 10.1, 10.8, 10.9, 12.1, 12.6, 12.7, 13.1, 13.5_

  - [x] 5.3 Write routes in `backend/app/routers/students.py`
    - Add `POST /me/hostel/application` (201, `HostelApplicationView`) and `POST /me/complaints` (201, `ComplaintOut`)
    - Guard with `require_role("student")` and `get_current_student`, strict body schemas, 401, 403, 409 and 422 as specified
    - _Requirements: 9.1, 9.2, 9.3, 9.4, 9.9, 9.10, 11.1, 11.2, 11.4, 11.8, 11.9, 13.3, 13.5_

- [x] 6. Backend tests
  - [x] 6.1 Write property tests for the profile
    - Create `backend/tests/test_property_student_profile.py` using the `client` and `db_session` fixtures, `max_examples` 20 to 30 for database tests
    - **Property 1: Contact details round trip**
    - **Property 2: Profile patch rejects unknown or invalid fields**
    - **Property 3: Profile updates are isolated per student**
    - **Validates: Requirements 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.8, 3.11, 13.1, 13.2, 13.3**

  - [x] 6.2 Write property tests for courses and timetable
    - Create `backend/tests/test_property_student_courses_timetable.py`
    - **Property 4: Enrolled courses list is exact, shaped and ordered**
    - **Property 5: Timetable slots are exact, shaped and ordered**
    - **Validates: Requirements 4.1, 4.2, 4.3, 4.4, 4.6, 5.1, 5.2, 5.3, 5.4**

  - [x] 6.3 Write property tests for results
    - Create `backend/tests/test_property_student_results.py`
    - **Property 8: Published results only, correctly aggregated**
    - **Property 9: Results ordering**
    - **Property 10: Results isolation**
    - **Validates: Requirements 7.1, 7.2, 7.3, 7.4, 7.5, 7.6, 7.7, 7.8, 7.9, 7.12, 13.1, 13.2, 13.3**

  - [x] 6.4 Write property tests for announcements
    - Create `backend/tests/test_property_student_announcements.py`
    - **Property 11: Visible announcements are exact, shaped and ordered**
    - **Property 12: Announcement limit is respected**
    - **Validates: Requirements 8.1, 8.2, 8.3, 8.4, 8.5, 8.6, 8.7, 8.8**

  - [x] 6.5 Write property tests for the hostel view and application
    - Create `backend/tests/test_property_student_hostel.py`
    - **Property 13: Hostel view is a deterministic function of application and allocation state**
    - **Property 14: Hostel view isolation**
    - **Property 15: Hostel application creation succeeds exactly once when none is active**
    - **Property 16: Hostel application rejected while active**
    - **Property 17: Hostel application input validation**
    - **Validates: Requirements 9.1, 9.2, 9.4, 9.7, 9.8, 10.2, 10.3, 10.4, 10.5, 10.6, 10.7, 13.1, 13.2, 13.3**

  - [x] 6.6 Write property tests for complaints
    - Create `backend/tests/test_property_student_complaints.py`
    - **Property 18: Complaint creation requires an active allocation**
    - **Property 19: Complaint input validation**
    - **Property 20: Complaints list is exact, shaped and ordered, and isolated**
    - **Validates: Requirements 11.1, 11.3, 11.5, 11.6, 11.7, 12.1, 12.2, 12.3, 12.4, 13.1, 13.2, 13.3**

  - [x] 6.7 Write endpoint tests for profile, courses, timetable, results and announcements
    - Create `backend/tests/test_student_portal_read_endpoints.py`
    - For every endpoint: success with a student token, 401 without a token, 403 for faculty, hostel_admin and system_admin tokens
    - PATCH cases: phone only, address only, clearing a value, 422 for `full_name`, `roll_number`, `email` and `program` with data unchanged, 422 for an invalid phone, 422 for an empty body
    - Results: an unpublished mark never appears in any field, and a course with only unpublished marks is omitted
    - Two students with data each receive only their own records, and a foreign student identifier in path, query or body does not return or change the other student's data
    - 422 for `limit` outside 1 to 100 or non-integer
    - _Requirements: 2.4, 2.5, 3.1, 3.3, 3.5, 3.6, 3.7, 3.9, 3.10, 4.7, 4.8, 5.6, 5.7, 7.6, 7.7, 7.10, 7.11, 8.7, 8.9, 8.10, 13.2, 13.3, 19.1, 19.2, 19.3, 19.4, 19.5, 19.6, 19.7_

  - [x] 6.8 Write endpoint tests for hostel and complaints
    - Create `backend/tests/test_student_portal_hostel_endpoints.py`
    - Success, 401 and 403 for the three other roles on GET `/me/hostel`, POST `/me/hostel/application`, GET and POST `/me/complaints`
    - Applications: first succeeds, second pending returns 409, after approval returns 409, after rejection succeeds, invalid room type returns 422, extra `status` field returns 422
    - Hostel view: allocation null before allocation, room number and bed label after an active allocation, null when `active` is false, remarks only when rejected
    - Complaints: success with an Active_Allocation, 409 without one, 422 for an empty description and for an extra `status` field
    - Concurrency: two inserts for the same student against the partial unique index leave exactly one active row
    - Two students with data each receive only their own records
    - _Requirements: 9.1, 9.4, 9.5, 9.6, 9.7, 9.8, 9.9, 9.10, 10.3, 10.4, 10.5, 10.8, 10.9, 11.1, 11.5, 11.6, 11.7, 11.8, 11.9, 12.6, 12.7, 19.1, 19.2, 19.3, 19.5, 19.8, 19.9, 19.10_

- [x] 7. Checkpoint - Backend complete
  - Run `pytest` inside `backend/venv`, then `alembic upgrade head` against the dev database. Ensure all tests pass, ask the user if questions arise.

- [x] 8. Seed data
  - [x] 8.1 Extend `backend/seed.py`
    - First demo student gets `phone` and `address`, and at least one other demo student keeps them null
    - At least 1 timetable slot for every course with an enrolled demo student, on at least 3 different days overall
    - First demo student: published marks in at least 2 courses and at least 1 unpublished mark
    - Hostel applications with `preferred_room_type` set: one approved with an active allocation for the first demo student, one rejected with `rejection_reason` for another demo student
    - At least 2 complaints for the student with an active allocation, with different statuses
    - Idempotent (lookup before insert), fictional data only
    - _Requirements: 18.1, 18.2, 18.3, 18.4, 18.5, 18.6, 18.7_

  - [x] 8.2 Extend seed tests
    - Extend `backend/tests/test_seed.py` to assert each seeded fact above and that a second run creates no duplicate rows
    - _Requirements: 18.1, 18.2, 18.3, 18.4, 18.5, 18.6, 18.7_

- [x] 9. Frontend components, pages and routing
  - [x] 9.1 Create `frontend/src/components/StatusBadge.jsx`
    - Render a labeled badge with a distinct color for each of `pending`, `approved`, `rejected`, `open`, `in_progress`, `resolved`
    - _Requirements: 14.5_

  - [x] 9.2 Update `frontend/src/config/sidebarItems.js`
    - Student items: Dashboard, Profile, Courses, Timetable, Attendance, Results, Announcements, Hostel, Complaints with paths under `/student/`
    - _Requirements: 14.1_

  - [x] 9.3 Build `frontend/src/pages/student/Profile.jsx`
    - Load with `useApiResource` from `/students/me` and `ResourceState`
    - Name, email, roll number and program as read-only text, phone and address as inputs
    - Save sends PATCH `/students/me` with `phone` and `address` only, disables Save while in progress, shows a success message and saved values, and on failure shows `error.response.data.detail` and keeps the entered values
    - _Requirements: 14.4, 15.1, 15.2, 15.3, 15.4, 15.5, 15.6_

  - [x] 9.4 Build the Courses and Timetable pages
    - `Courses.jsx`: DataTable with course code, title and faculty name, empty-state message
    - `Timetable.jsx`: slots grouped by day Monday to Sunday with time range, course code and title, empty-state message
    - _Requirements: 14.4, 15.7, 15.8_

  - [x] 9.5 Build the Results and Announcements pages
    - `Results.jsx`: one DashboardCard per course with a DataTable of assessment type, score and max score, plus total, percentage and grade, and an empty state stating that no results are published
    - `Announcements.jsx`: title, body, created date and a course code label or "University" when null, with an empty state
    - _Requirements: 14.4, 16.1, 16.2, 16.3, 16.4_

  - [x] 9.6 Build `frontend/src/pages/student/Hostel.jsx`
    - Show the application status with `StatusBadge`, remarks when present, room number and bed label when `allocation` is not null, and "No application submitted" when `application` is null
    - Render the form (room type select, optional special requirements textarea) only while `can_apply` is true
    - Submit sends POST `/students/me/hostel/application`, disables submit while in progress, reloads after success, and on failure shows the error detail and keeps the entered values
    - _Requirements: 14.4, 17.1, 17.2, 17.3, 17.4, 17.5, 17.6_

  - [x] 9.7 Build `frontend/src/pages/student/Complaints.jsx`
    - DataTable with description, `StatusBadge` and created date, with an empty state
    - Form with a textarea limited to 1000 characters, POST `/students/me/complaints`, submit disabled while in progress, form cleared and list reloaded after success, and on a 409 the error detail is shown and the description kept
    - _Requirements: 14.4, 17.7, 17.8, 17.9, 17.10_

  - [x] 9.8 Register the routes in `frontend/src/App.jsx`
    - Add `/student/profile`, `/student/courses`, `/student/timetable`, `/student/results`, `/student/announcements`, `/student/hostel` and `/student/complaints`, each inside `ProtectedRoute` with role `student` and the `PortalShell` layout
    - Leave `/student/dashboard` and `/student/attendance` unchanged
    - _Requirements: 14.2, 14.3_

  - [x] 9.9 Write Vitest tests for the pages and StatusBadge
    - Profile: Save sends only `phone` and `address`, Save disabled while saving, error detail shown with values kept
    - Results: empty state shown when `courses` is empty
    - Hostel: form hidden when `can_apply` is false, shown when true, "No application submitted" when `application` is null, room and bed shown with an allocation
    - Courses, Timetable, Announcements, Complaints: data and empty-state rendering, complaint 409 keeps the description
    - StatusBadge: a distinct class for each of the six statuses
    - Mock the `api` module as the existing page tests do
    - _Requirements: 14.5, 15.3, 15.4, 15.5, 16.2, 17.2, 17.3, 17.4, 17.10, 19.13_

- [x] 10. Final checkpoint - Ensure all tests pass
  - Run `pytest` inside `backend/venv` and `npx vitest --run` in `frontend/`. Ensure all tests pass, ask the user if questions arise.

## Notes

- Tasks marked with `*` are optional and can be skipped for a faster MVP.
- Each task references specific requirements for traceability.
- Property tests use Hypothesis. Grade tests run on pure functions with no database. Endpoint-level properties use the `client` and `db_session` fixtures with 20 to 30 examples.
- Frontend tests are example tests only. Property-based testing does not apply to UI rendering.
- Faculty publishing of marks, hostel admin allocation and complaint handling, and the AI assistant are out of scope for this spec.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1", "2.1"] },
    { "id": 1, "tasks": ["1.2", "2.2", "2.3"] },
    { "id": 2, "tasks": ["1.3", "1.4"] },
    { "id": 3, "tasks": ["3"] },
    { "id": 4, "tasks": ["4.1"] },
    { "id": 5, "tasks": ["4.2"] },
    { "id": 6, "tasks": ["4.3"] },
    { "id": 7, "tasks": ["5.1"] },
    { "id": 8, "tasks": ["5.2"] },
    { "id": 9, "tasks": ["5.3"] },
    { "id": 10, "tasks": ["6.1", "6.2", "6.3", "6.4", "6.5", "6.6", "6.7", "6.8"] },
    { "id": 11, "tasks": ["7"] },
    { "id": 12, "tasks": ["8.1"] },
    { "id": 13, "tasks": ["8.2"] },
    { "id": 14, "tasks": ["9.1", "9.2"] },
    { "id": 15, "tasks": ["9.3", "9.4", "9.5", "9.6", "9.7"] },
    { "id": 16, "tasks": ["9.8"] },
    { "id": 17, "tasks": ["9.9"] },
    { "id": 18, "tasks": ["10"] }
  ]
}
```
