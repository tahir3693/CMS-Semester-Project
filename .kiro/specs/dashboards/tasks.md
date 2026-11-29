# Implementation Plan: Dashboards

## Overview

Build the first working screens of the student, faculty and hostel portals on top of the completed db-auth spec. Backend work comes first (migration, services, schemas, routers, seed, pytest and Hypothesis tests), then the React components, pages, routing and Vitest tests.

Rules that apply to every task:
- Run all backend commands inside `backend/venv` (Python 3.13): `.\venv\Scripts\activate` from `backend/`, then `pytest`, `alembic`, `pip`. Do not create another virtual environment.
- Run frontend tests once with `npx vitest --run`. Do not start watch mode or dev servers.
- Every private endpoint depends on `get_current_user` and `require_role(...)`. No endpoint takes a client-supplied student or faculty id to choose whose data is returned.
- Schema changes go through Alembic. Seed data is fictional only.
- Work on branch `spec/dashboards`, with small commits.

## Tasks

- [x] 1. Schema changes for published results and rejection reasons
  - [x] 1.1 Create Alembic migration `0002`
    - Add `backend/alembic/versions/0002_marks_published_and_rejection_reason.py` with `down_revision = "0001"`
    - Upgrade adds `marks.is_published` (Boolean, NOT NULL, `server_default=sa.text("false")`), `marks.published_at` (DateTime timezone=True, nullable) and `hostel_applications.rejection_reason` (Text, nullable)
    - Downgrade drops the three columns and changes nothing else
    - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 1.7_

  - [x] 1.2 Update the `Mark` and `HostelApplication` models
    - In `backend/app/models/mark.py` add `is_published` (`server_default=text("false")`) and `published_at`
    - In `backend/app/models/hostel_application.py` add `rejection_reason` as `Text`, nullable
    - Names, types and defaults must match the migration
    - _Requirements: 1.6_

  - [x] 1.3 Extend migration tests for revision `0002`
    - Extend `backend/tests/test_migrations.py` using the existing throw-away database setup
    - Assert upgrade adds the three columns, existing `marks` rows get `is_published` false, and downgrade removes only those columns
    - _Requirements: 1.4, 1.5, 1.7, 18.10_

- [x] 2. Attendance service and dependencies
  - [x] 2.1 Implement `backend/app/services/attendance.py`
    - `attendance_percentage(present: int, total: int) -> Decimal`: `present / total * 100` rounded to 2 decimals using `Decimal`, `Decimal("0.00")` when total is 0
    - `AttendanceCounts` dataclass (`present`, `absent`, `leave`, `total`, `percentage`) and `summarize(...)` helper, where `leave` counts toward total and not toward present
    - This is the only place a percentage is computed
    - _Requirements: 2.1, 2.2, 2.3, 2.4_

  - [x] 2.2 Write property test for the attendance percentage
    - Create `backend/tests/test_property_attendance_percentage.py` with Hypothesis, `max_examples=100`
    - **Property 1: Attendance percentage is present/total scaled to 100, rounded to 2 decimals, bounded**
    - **Validates: Requirements 2.1, 2.2, 2.5**

  - [x] 2.3 Write unit tests for the attendance service
    - Create `backend/tests/test_attendance_service.py`
    - Cover total 0, `leave` records counted in total only, and a rounding case such as 1/3 giving 33.33
    - _Requirements: 2.2, 2.4, 18.9_

  - [x] 2.4 Add `get_current_faculty` and `get_assigned_course` to `backend/app/core/deps.py`
    - `get_current_faculty(user, db) -> Faculty` mirrors `get_current_student` and returns 404 when no `faculty` row is linked
    - `get_assigned_course(course_id, faculty, db) -> Course` returns 404 when the course is missing and 403 with `{"detail": "Insufficient permissions"}` when `course.faculty_id != faculty.id`
    - _Requirements: 5.11, 7.4, 7.5, 8.5, 8.6_

- [x] 3. Checkpoint - Foundation
  - Run `pytest` inside `backend/venv`. Ensure all tests pass, ask the user if questions arise.

- [x] 4. Student endpoints
  - [x] 4.1 Add student schemas and service functions
    - In `backend/app/schemas/dashboards.py` add `StudentDashboardOut`, `StudentAttendanceOut` and `CourseAttendanceSummary`
    - In `backend/app/services/dashboards.py` add `build_student_dashboard(db, student)` and `build_student_attendance(db, student)`
    - Latest 3 results: `is_published` true, ordered by `published_at` desc then `id` desc, in SQL with `LIMIT 3`
    - Latest 3 announcements: `course_id IS NULL OR course_id IN (enrolled)`, ordered by `created_at` desc then `id` desc, `LIMIT 3`
    - Latest application: greatest `submitted_at`, ties by greatest `id`, or null
    - Attendance: grouped queries, percentages only through `attendance_percentage`; enrolled courses with no records return zero counts and `0.00`
    - _Requirements: 3.3, 3.4, 3.5, 3.6, 3.7, 3.8, 3.9, 3.10, 4.2, 4.3, 4.4, 4.6_

  - [x] 4.2 Add student routes to `backend/app/routers/students.py`
    - `GET /api/v1/students/me/dashboard` and `GET /api/v1/students/me/attendance`
    - Guard with `require_role("student")`, derive the student from the JWT, accept no identifier
    - Return 401, 403 and 404 as specified
    - _Requirements: 3.1, 3.2, 3.11, 3.12, 3.13, 4.1, 4.5, 4.7, 4.8_

  - [x] 4.3 Write property tests for student selection rules
    - Create `backend/tests/test_property_student_dashboard_selection.py` on the pure selection logic and service layer
    - **Property 3: Latest-3 published results are correctly filtered, limited and ordered**
    - **Property 4: Latest-3 visible announcements are correctly filtered, limited and ordered**
    - **Property 5: Latest hostel application selection**
    - **Validates: Requirements 3.6, 3.7, 3.8, 3.9, 3.10**

  - [x] 4.4 Write property tests for student ownership and attendance isolation
    - Create `backend/tests/test_property_student_dashboard_isolation.py` using the `client` and `db_session` fixtures, `max_examples` 20 to 30
    - **Property 2: Student ownership is JWT-derived regardless of supplied identifiers**
    - **Property 6: Student attendance isolation across students and courses**
    - **Validates: Requirements 3.2, 4.5, 4.6**

  - [x] 4.5 Write endpoint tests for the student endpoints
    - Create `backend/tests/test_student_dashboard_endpoints.py`
    - Success with a student token, 401 without a token, 403 for faculty, hostel_admin and system_admin tokens, 404 for a student user with no `students` row
    - Published filter, limit of 3, ordering, announcement scope, per-course counts including a course with no records
    - _Requirements: 3.1, 3.6, 3.7, 3.8, 3.9, 3.11, 3.12, 3.13, 4.1, 4.4, 4.7, 4.8, 18.1, 18.2, 18.3, 18.6_

- [x] 5. Faculty and course attendance endpoints
  - [x] 5.1 Add faculty dashboard schemas and service
    - Add `FacultyDashboardOut`, `AssignedCourseOut` and `RecentAttendanceOut` to `backend/app/schemas/dashboards.py`
    - Add `build_faculty_dashboard(db, faculty)` to `backend/app/services/dashboards.py`: assigned courses with enrolled counts, distinct enrolled students, and per-course counts for the latest `attendance_date`
    - Courses with no attendance return a null date and zero counts. A faculty member with no courses gets empty lists and 0.
    - _Requirements: 5.3, 5.4, 5.5, 5.6, 5.7, 5.8_

  - [x] 5.2 Add `GET /api/v1/faculty/me/dashboard` to `backend/app/routers/faculty.py`
    - Guard with `require_role("faculty")` and `get_current_faculty`, accept no identifier
    - _Requirements: 5.1, 5.2, 5.9, 5.10, 5.11_

  - [x] 5.3 Add attendance schemas and the `courses` router, then wire it into the app
    - Create `backend/app/schemas/attendance.py`: `AttendanceRecordIn` (`status: Literal["present","absent","leave"]`), `AttendanceUpsertIn` (`attendance_date: date`, `records` with min length 1), `AttendanceRosterOut`, `AttendanceUpsertOut`
    - Create `backend/app/routers/courses.py` with `GET /faculty/me/courses`, `GET /courses/{course_id}/attendance?date=` (roster ordered by roll number, null status when no record) and `POST /courses/{course_id}/attendance`
    - POST validates everything before any write, then upserts keyed on student, course and date inside one transaction with a single commit. It returns 422 for duplicate `student_id`, non-enrolled `student_id`, future date or empty records, and returns created and updated counts.
    - Use `get_assigned_course` for both course endpoints
    - Register the router in `backend/app/main.py` under `/api/v1`
    - _Requirements: 6.1, 6.2, 6.3, 6.4, 7.1, 7.2, 7.3, 7.4, 7.5, 7.6, 7.7, 7.8, 8.1, 8.2, 8.3, 8.4, 8.5, 8.6, 8.7, 8.8, 8.9, 8.10, 8.11, 8.12_

  - [x] 5.4 Write property tests for the faculty dashboard
    - Create `backend/tests/test_property_faculty_dashboard.py`
    - **Property 7: Faculty course and enrollment aggregation is faithful and isolated**
    - **Property 8: Recent attendance reflects the most recent date per assigned course**
    - **Validates: Requirements 5.3, 5.4, 5.5, 5.6, 5.7**

  - [x] 5.5 Write property tests for course attendance
    - Create `backend/tests/test_property_course_attendance.py` using the `client` and `db_session` fixtures
    - **Property 9: Course attendance roster is complete, correctly matched and ordered**
    - **Property 10: Course ownership guards access by faculty**
    - **Property 11: Attendance upsert is idempotent and matches input exactly**
    - **Property 12: Invalid attendance batches are rejected atomically**
    - **Validates: Requirements 6.2, 7.1, 7.2, 7.3, 7.5, 8.1, 8.2, 8.3, 8.6, 8.7, 8.8, 8.10**

  - [x] 5.6 Write endpoint tests for faculty and course endpoints
    - Create `backend/tests/test_faculty_course_endpoints.py`
    - Success, 401 and 403 for every other role on `faculty/me/dashboard`, `faculty/me/courses`, `GET` and `POST /courses/{id}/attendance`
    - A faculty member gets 403 when reading or saving another faculty member's course and nothing is stored
    - Saving twice leaves exactly one record holding the second status
    - 404 unknown course, 422 for a missing or invalid `date`, empty records, future date and bad status
    - _Requirements: 5.1, 5.8, 5.9, 5.10, 6.1, 6.3, 6.4, 7.4, 7.5, 7.6, 8.5, 8.6, 8.7, 8.8, 8.9, 18.1, 18.2, 18.3, 18.4, 18.5_

- [x] 6. Hostel endpoints
  - [x] 6.1 Add hostel schemas and services
    - Create `backend/app/schemas/hostel.py`: `HostelApplicationOut` (only `id`, `student_full_name`, `student_roll_number`, `status`, `rejection_reason`, `submitted_at`) and `HostelApplicationReviewIn` (`status: Literal["approved","rejected"]`, `rejection_reason`, trimmed, 1 to 500 characters required when rejecting) as Pydantic v2 models
    - Add `HostelDashboardOut` to `backend/app/schemas/dashboards.py` only if it is not already placed in `schemas/hostel.py`. Pick one location and use it consistently.
    - Create `backend/app/services/hostel.py`: `count_available_beds(db)` (beds with no active allocation), `build_hostel_dashboard(db)`, and `review_application(db, application, decision, reason)`, which raises 409 when the status is not `pending`, sets or clears `rejection_reason`, and never touches `hostel_allocations`
    - _Requirements: 9.2, 9.3, 9.4, 9.5, 10.2, 10.5, 11.1, 11.2, 11.3, 11.4, 11.5, 11.7, 11.8_

  - [x] 6.2 Add hostel routes to `backend/app/routers/hostel.py`
    - `GET /hostel/dashboard`, `GET /hostel/applications` with an optional `status` filter validated against the three values and ordered by `submitted_at` desc then `id` desc, and `PATCH /hostel/applications/{id}`
    - Guard all with `require_role("hostel_admin")`. Return 404 for an unknown id, 409 for a non-pending application, 422 for invalid input, and leave the row unchanged on failure.
    - _Requirements: 9.1, 9.6, 9.7, 10.1, 10.3, 10.4, 10.6, 10.7, 11.6, 11.9, 11.10_

  - [x] 6.3 Write property tests for hostel rules
    - Create `backend/tests/test_property_hostel.py`
    - **Property 13: Available beds excludes only actively allocated beds**
    - **Property 14: Hostel application list ordering and status filter**
    - **Property 15: Application list responses never expose unlisted fields**
    - **Property 16: Approving a pending application only changes status and reason**
    - **Property 17: Rejecting stores the trimmed reason**
    - **Property 18: Invalid rejection reasons are rejected without side effects**
    - **Property 19: Reviewing a non-pending application is refused**
    - **Validates: Requirements 9.3, 10.1, 10.3, 10.5, 11.1, 11.2, 11.3, 11.4, 11.7**

  - [x] 6.4 Write endpoint tests for the hostel endpoints
    - Create `backend/tests/test_hostel_endpoints.py`
    - Success, 401 and 403 for student, faculty and system_admin tokens on all three endpoints
    - Counts for rooms, pending applications and open complaints, and a bed with an inactive allocation counted as available
    - Approve, reject with reason, reject without reason (422), invalid status (422), unknown id (404), already reviewed (409), and no allocation row created on approval
    - 422 for an invalid `status` query value
    - _Requirements: 9.1, 9.2, 9.4, 9.5, 9.6, 9.7, 10.1, 10.4, 10.6, 10.7, 11.1, 11.2, 11.3, 11.4, 11.5, 11.6, 11.7, 11.9, 11.10, 18.1, 18.2, 18.3, 18.7, 18.8_

- [x] 7. Checkpoint - Backend complete
  - Run `pytest` inside `backend/venv`, then `alembic upgrade head` against the dev database. Ensure all tests pass, ask the user if questions arise.

- [x] 8. Seed data
  - [x] 8.1 Extend `backend/seed.py`
    - First demo student: at least 4 published marks with distinct `published_at` and at least 1 unpublished mark
    - At least 4 announcements visible to that student with distinct `created_at`: an enrolled-course one, a NULL `course_id` one, plus one for a course the student is not enrolled in
    - Attendance with a mix of `present`, `absent` and `leave` for each demo student in at least one course
    - Hostel applications with `pending`, `approved` and `rejected` statuses, where the rejected one has a `rejection_reason`
    - At least one room with beds, one active allocation and one bed without an active allocation
    - At least one `open` and one `resolved` complaint
    - Idempotent (lookup before insert), fictional data only
    - _Requirements: 19.1, 19.2, 19.3, 19.4, 19.5, 19.6, 19.7, 19.8_

  - [x] 8.2 Extend seed tests
    - Extend `backend/tests/test_seed.py` to assert each seeded fact above and that a second run creates no duplicate rows
    - _Requirements: 19.1, 19.2, 19.3, 19.4, 19.5, 19.6, 19.7_

- [x] 9. Checkpoint - Backend and seed
  - Run the full `pytest` suite inside `backend/venv`. Ensure all tests pass, ask the user if questions arise.

- [x] 10. Frontend components, pages and routing
  - [x] 10.1 Set up Vitest for the frontend
    - Add `vitest`, `jsdom`, `@testing-library/react`, `@testing-library/jest-dom` and `@testing-library/user-event` as devDependencies
    - Configure `test` (jsdom, setup file) in `frontend/vite.config.js` and add a `"test": "vitest --run"` script to `frontend/package.json`
    - _Requirements: 12.1_

  - [x] 10.2 Build the shared presentation components
    - Rewrite `frontend/src/components/DashboardCard.jsx` (title, optional description, children, bordered panel)
    - Create `StatCard.jsx` (label, value, optional secondary text) and `DataTable.jsx` (`columns` with optional `render`, `data`, `emptyMessage`, `overflow-x-auto` container)
    - _Requirements: 12.1, 12.2, 12.3, 12.4, 12.5, 12.6_

  - [x] 10.3 Build the loading and error handling pieces
    - Create `frontend/src/hooks/useApiResource.js` returning `{data, loading, error, reload}`
    - Add a small shared component that renders the loading indicator, the 5xx or network error with a Retry button, and the 403 permission message
    - Confirm the 401 interceptor in `frontend/src/services/api.js` clears the session and redirects to login. Adjust it only if it does not.
    - _Requirements: 13.1, 13.2, 13.3, 13.4_

  - [x] 10.4 Rewrite the Sidebar and PortalShell
    - `Sidebar.jsx` takes `items: [{label, path}]` and uses `NavLink` for client-side navigation and active-route styling
    - Add a per-role config: student (Dashboard, Attendance), faculty (Dashboard, Mark Attendance), hostel_admin (Dashboard, Applications)
    - `PortalShell.jsx` renders the sidebar beside content from 768px and behind a toggle below 768px, with the content as an `<Outlet/>`
    - _Requirements: 14.1, 14.2, 14.3, 14.4, 14.5, 14.6, 14.7, 14.8_

  - [x] 10.5 Build the student pages
    - `frontend/src/pages/student/Dashboard.jsx`: profile card, StatCards for enrolled courses and overall attendance, results DataTable with an empty state, announcements list, hostel application status ("No application submitted" when null, rejection reason when rejected)
    - `frontend/src/pages/student/Attendance.jsx`: DataTable with course, present, absent, leave, total classes and percentage
    - Stat and card grids: 1 column below 640px, 2 from 640px, 3 or more from 1024px
    - _Requirements: 14.9, 15.1, 15.2, 15.3, 15.4, 15.5_

  - [x] 10.6 Build the faculty pages
    - `frontend/src/pages/faculty/Dashboard.jsx`: StatCards for assigned courses and total enrolled students, DataTable of recent attendance per course
    - `frontend/src/pages/faculty/MarkAttendance.jsx`: course choices from `/faculty/me/courses`, date input with `max` set to today, roster loaded on course and date selection, saved status preselected and `present` as the default, Save posts one record per listed student, Save disabled while in progress, error detail shown with values kept, success message on save
    - _Requirements: 13.5, 13.6, 14.9, 16.1, 16.2, 16.3, 16.4, 16.5, 16.6, 16.7, 16.8_

  - [x] 10.7 Build the hostel pages
    - `frontend/src/pages/hostel/Dashboard.jsx`: StatCards for total rooms, available beds, pending applications and open complaints
    - `frontend/src/pages/hostel/Applications.jsx`: DataTable with name, roll number, status, submitted date and actions, status filter sent as the `status` query parameter, Approve and Reject only on pending rows, Reject shows a reason input and sends no PATCH until the reason is non-empty, the row updates in place from the PATCH response, error and success messages
    - _Requirements: 13.5, 13.6, 14.9, 17.1, 17.2, 17.3, 17.4, 17.5, 17.6, 17.7_

  - [x] 10.8 Register the routes in `frontend/src/App.jsx`
    - Add `/student/dashboard`, `/student/attendance`, `/faculty/dashboard`, `/faculty/attendance`, `/hostel/dashboard` and `/hostel/applications`, each inside `ProtectedRoute` with the matching role and the `PortalShell` layout, with each role's base path redirecting to its dashboard
    - _Requirements: 14.5, 14.10_

  - [x] 10.9 Write Vitest tests for the shared components
    - Create tests for `DashboardCard`, `StatCard` and `DataTable`: title, description and children, secondary text, header and row rendering, custom render function, empty-state message, scroll container class
    - _Requirements: 12.1, 12.2, 12.3, 12.4, 12.5, 12.6_

  - [x] 10.10 Write Vitest tests for navigation and request states
    - Sidebar entries per role, active entry marking, and navigation without a reload, using `MemoryRouter`
    - `useApiResource` and the error component for loading, success, 5xx with Retry, 403 message, and 401 clearing the session and redirecting
    - _Requirements: 13.1, 13.2, 13.3, 13.4, 14.2, 14.3, 14.4, 14.5, 14.6_

  - [x] 10.11 Write Vitest tests for the pages with a mocked `api` module
    - Student: empty results state, "No application submitted", rejection reason shown
    - Faculty: preselected saved status, `present` default, Save disabled while saving, error keeps values, today as max date
    - Hostel: Approve and Reject only on pending rows, no PATCH until a reason is entered, row updates after success, filter sends `status`
    - _Requirements: 13.5, 13.6, 15.2, 15.3, 15.4, 16.4, 16.5, 16.7, 16.8, 17.3, 17.4, 17.5, 17.6, 17.7_

- [x] 11. Final checkpoint - Ensure all tests pass
  - Run `pytest` inside `backend/venv` and `npx vitest --run` in `frontend/`. Ensure all tests pass, ask the user if questions arise.

## Notes

- Tasks marked with `*` are optional and can be skipped for a faster MVP.
- Each task references specific requirements for traceability.
- Property tests use Hypothesis. Pure selection and aggregation logic runs without a database. Tests that check "nothing was written" use the `client` and `db_session` fixtures.
- Faculty publishing of marks and creating hostel allocations are out of scope for this spec.
- Frontend page and component tests are example tests only. Property-based testing does not apply to UI rendering.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1"] },
    { "id": 1, "tasks": ["1.2"] },
    { "id": 2, "tasks": ["1.3", "2.1", "2.4"] },
    { "id": 3, "tasks": ["2.2", "2.3"] },
    { "id": 4, "tasks": ["3"] },
    { "id": 5, "tasks": ["4.1", "5.3", "6.1"] },
    { "id": 6, "tasks": ["4.2", "5.1", "6.2"] },
    { "id": 7, "tasks": ["5.2"] },
    { "id": 8, "tasks": ["4.3", "4.4", "4.5", "5.4", "5.5", "5.6", "6.3", "6.4"] },
    { "id": 9, "tasks": ["7"] },
    { "id": 10, "tasks": ["8.1"] },
    { "id": 11, "tasks": ["8.2"] },
    { "id": 12, "tasks": ["9"] },
    { "id": 13, "tasks": ["10.1", "10.2", "10.3", "10.4"] },
    { "id": 14, "tasks": ["10.5", "10.6", "10.7"] },
    { "id": 15, "tasks": ["10.8"] },
    { "id": 16, "tasks": ["10.9", "10.10", "10.11"] },
    { "id": 17, "tasks": ["11"] }
  ]
}
```
