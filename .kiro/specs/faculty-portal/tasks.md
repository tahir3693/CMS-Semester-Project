# Implementation Plan: Faculty Portal

## Overview

Backend is Python 3.13 (FastAPI, SQLAlchemy 2.x, Alembic, Pydantic v2) and frontend is React (Vite) with Tailwind, as in the design. All backend commands run inside `backend/venv` (activate with `.\venv\Scripts\activate`). The plan goes in this order: schema and models, pure services, schemas, course read endpoints, marks, announcements and timetable, performance, seed data, frontend. Each backend step ends with the router wired into `main.py` so no code is left orphaned. Test sub-tasks are optional (`*`).

## Tasks

- [x] 1. Schema changes for marks and student semester
  - [x] 1.1 Update the `Mark` and `Student` models
    - In `backend/app/models/mark.py` add `UniqueConstraint("student_id", "course_id", "assessment_type", name="uq_marks_student_course_assessment")`, `CheckConstraint` named `assessment_type_allowed` and `CheckConstraint` named `score_range` to `__table_args__`
    - In `backend/app/models/student.py` add `semester: Mapped[int | None]` (SmallInteger, nullable) with `CheckConstraint` named `semester_range`
    - _Requirements: 2.1, 2.2, 2.3, 2.6, 3.2_

  - [x] 1.2 Create Alembic migration `0004_faculty_portal.py`
    - Set `down_revision = "0003"`; upgrade adds the unique constraint, the two `marks` check constraints (using `op.f(...)` names `ck_marks_assessment_type_allowed` and `ck_marks_score_range`), the `students.semester` column and `ck_students_semester_range`
    - Downgrade removes them in reverse order; no row is modified
    - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5, 2.7_

  - [x] 1.3 Extend `backend/tests/test_migrations.py` for revision 0004
    - Upgrade to 0004, check each constraint rejects a bad insert, check seeded rows survive, and downgrade cleanly
    - _Requirements: 2.1, 2.2, 2.3, 2.5, 2.7, 15.14_

- [x] 2. Pure services for performance and marks
  - [x] 2.1 Implement `backend/app/services/performance.py`
    - Named threshold constants 75, 80, 50, 60, `PerformanceStatus` Literal and `classify_performance(attendance_pct, marks_pct)` with the rule in a docstring; None inputs are skipped
    - _Requirements: 12.1, 12.2, 12.3, 12.4, 12.5, 12.6_

  - [x] 2.2 Write property test for `classify_performance`
    - **Property 2: Performance classification matches the rule**
    - File `backend/tests/test_property_performance_service.py` with an independent oracle; at least 100 examples
    - **Validates: Requirements 12.2, 12.3, 12.4, 12.5, 12.8, 12.9**

  - [x] 2.3 Write unit tests for `classify_performance`
    - Boundaries 74.99, 75, 79.99, 80, 49.99, 50, 59.99, 60 and null inputs in `backend/tests/test_performance_service.py`
    - _Requirements: 15.9_

  - [x] 2.4 Implement `backend/app/services/marks.py`
    - `MarksSummary` dataclass and `summarize_marks(marks)` that sums scores, then calls `course_percentage` and `calculate_grade`; empty input gives 0, 0, 0.00, `F`
    - _Requirements: 8.3, 8.4, 8.5, 8.6_

  - [x] 2.5 Write property test for `summarize_marks`
    - **Property 1: Marks summary consistency**
    - File `backend/tests/test_property_marks_service.py`
    - **Validates: Requirements 8.3, 8.4, 8.5, 8.6, 8.8**

  - [x] 2.6 Write unit tests for `summarize_marks`
    - No marks, published and unpublished mix, a rounding case, grade boundaries 50, 60, 70, 85 in `backend/tests/test_marks_service.py`
    - _Requirements: 15.8_

- [x] 3. Pydantic schemas
  - Create `backend/app/schemas/faculty_courses.py`, `marks.py` and `announcements.py` with the request schemas (`extra="forbid"`, `score <= max_score` model validator, trimmed title and body) and the response schemas listed in the design, reusing `_Out` and `Percentage` from `schemas/dashboards.py`
  - Response schemas list only the fields named in the requirements, so `password_hash` cannot appear
  - _Requirements: 1.8, 7.7, 7.8, 7.9, 7.10, 10.2, 10.3, 10.7_

- [x] 4. Checkpoint - Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

- [x] 5. Class list, attendance summary and attendance dates
  - [x] 5.1 Add read endpoints to the courses router
    - Create `backend/app/services/faculty_courses.py` with `list_class`, `attendance_summary` and `attendance_dates`
    - Add GET `/courses/{id}/students`, `/courses/{id}/attendance/summary` and `/courses/{id}/attendance/dates` to `backend/app/routers/courses.py`, all using `get_assigned_course`; summary percentages come from `summarize`
    - _Requirements: 1.1, 1.2, 3.1, 3.2, 3.3, 3.4, 3.5, 4.1, 4.2, 4.3, 4.4, 4.5, 4.6, 5.1, 5.2, 5.3_

  - [x] 5.2 Write property tests for attendance summary, dates and correction
    - **Property 3: Attendance summary consistency**
    - **Property 4: Attendance dates list**
    - **Property 5: Attendance correction keeps one row and the last status**
    - File `backend/tests/test_property_faculty_attendance.py`
    - **Validates: Requirements 4.2, 4.3, 4.4, 4.5, 5.1, 5.2, 6.1, 6.2, 6.4**

  - [x] 5.3 Write example tests for class list and attendance correction
    - Class list ordering, exclusion of non-enrolled students and empty course
    - Correcting a past date updates the record, creates no second row and changes the summary percentage; a future date returns 422
    - _Requirements: 3.3, 3.4, 3.5, 6.3, 15.13_

- [x] 6. Marks entry, listing and publishing
  - [x] 6.1 Implement marks service functions and the marks router
    - Add `save_marks`, `list_course_marks` and `publish_marks` to `faculty_courses.py`: validate enrolment and duplicates before any write, upsert in one transaction, keep `is_published` and `published_at` on update, 409 on `IntegrityError`, publish with one `UPDATE ... RETURNING`
    - Create `backend/app/routers/marks.py` with GET and POST `/courses/{id}/marks` and PATCH `/courses/{id}/marks/publish`, and register it in `backend/app/main.py`
    - _Requirements: 1.1, 1.2, 7.1, 7.2, 7.3, 7.4, 7.5, 7.6, 7.11, 7.12, 7.13, 8.1, 8.2, 8.3, 8.7, 9.1, 9.2, 9.3, 9.4, 9.5, 9.6, 9.9_

  - [x] 6.2 Write property tests for marks entry
    - **Property 6: Marks entry is idempotent and the last values win**
    - **Property 7: Invalid marks requests store nothing**
    - File `backend/tests/test_property_marks_entry.py`
    - **Validates: Requirements 7.1, 7.2, 7.3, 7.4, 7.5, 7.6, 7.7, 7.8, 7.9, 7.10, 7.11, 7.12, 7.13**

  - [x] 6.3 Write property tests for publishing and student results
    - **Property 8: Publishing publishes exactly the matching unpublished marks**
    - **Property 9: Student results show exactly the published marks of enrolled courses**
    - File `backend/tests/test_property_marks_publish.py`
    - **Validates: Requirements 9.1, 9.2, 9.3, 9.4, 9.5, 9.7, 9.8, 9.9**

  - [x] 6.4 Write example tests for marks
    - Each validation failure as a named case with no stored mark; second entry wins; unpublished until published; visible only to students of that course; second publish returns 0; unknown `assessment_type` in publish returns 422
    - _Requirements: 9.6, 15.5, 15.6, 15.7_

- [x] 7. Course announcements and teaching timetable
  - [x] 7.1 Implement course announcements
    - Add `create_course_announcement` and `list_course_announcements` to `faculty_courses.py`
    - Create `backend/app/routers/announcements.py` with GET and POST `/courses/{id}/announcements` (201 on create, `posted_by_user_id` from the JWT user, `course_id` from the path) and register it in `main.py`
    - _Requirements: 10.1, 10.2, 10.3, 10.4, 10.5, 10.6, 10.7_

  - [x] 7.2 Write tests for announcements
    - **Property 11: Announcement text validation**
    - File `backend/tests/test_property_course_announcements.py` (schema-level)
    - Example tests: visible to an enrolled student, hidden from a student of another course, `course_id` in the body returns 422
    - **Validates: Requirements 10.2, 10.3, 10.5, 10.6, 10.7, 15.10**

  - [x] 7.3 Implement the teaching timetable
    - Add `list_teaching_timetable` to `faculty_courses.py`, importing `DAYS_OF_WEEK` from `services/students.py` and using the same `case()` weekday ordering
    - Add GET `/faculty/me/timetable` to `backend/app/routers/faculty.py` using `get_current_faculty`
    - _Requirements: 1.2, 11.1, 11.2, 11.3, 11.4, 11.5_

  - [x] 7.4 Write example tests for the timetable
    - Only the caller's slots, ordered by weekday then start time, empty list for a faculty member without slots
    - _Requirements: 11.3, 11.4, 11.5, 15.11_

- [x] 8. Student performance endpoint
  - [x] 8.1 Implement `course_performance` and the endpoint
    - Add `course_performance(db, course, status_filter)` to `faculty_courses.py` (null percentage when no attendance rows or no marks, `classify_performance` for status, filter applied after classification, read-only)
    - Add GET `/courses/{id}/performance` with `status: PerformanceStatus | None` query parameter to `courses.py`
    - _Requirements: 13.1, 13.2, 13.3, 13.4, 13.5, 13.6, 13.7, 13.8, 13.9, 13.10, 12.7_

  - [x] 8.2 Write tests for the performance endpoint
    - **Property 10: Performance view agrees with the services**
    - File `backend/tests/test_property_faculty_performance.py`; plus example tests for the expected seeded statuses and a 422 for an unknown `status` filter
    - **Validates: Requirements 13.2, 13.3, 13.4, 13.5, 13.6, 13.7, 13.8, 13.9, 13.10, 15.12**

- [ ] 9. Checkpoint - Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

- [ ] 10. Seed data
  - [ ] 10.1 Extend `backend/seed.py`
    - Idempotently set `students.semester` for the demo students, add an unpublished `final` mark, set scores in the first faculty course so one student is At Risk (15 of 50), one is Needs Attention (26 of 50) and the others stay Normal, and keep at least one announcement per course and two timetable slots per course; fictional data only
    - _Requirements: 3.2, 16.1, 16.2, 16.3, 16.4, 16.5_

  - [ ] 10.2 Extend `backend/tests/test_seed.py`
    - Every assessment type present with published and unpublished marks, one student per status via `classify_performance`, announcements and slots present, no duplicates after a second run
    - _Requirements: 16.1, 16.2, 16.3, 16.4_

- [ ] 11. Endpoint access-control tests
  - [ ] 11.1 Write `backend/tests/test_faculty_portal_endpoints.py`
    - Parametrize over every new endpoint: success for the owning faculty, 401 without token, 403 for student and hostel_admin, 403 for another faculty member with no row created, changed or published, 404 for an unknown course, 404 for a faculty user without a `faculty` row, exact response key sets and no `password_hash`
    - _Requirements: 1.3, 1.4, 1.5, 1.6, 1.7, 1.8, 15.1, 15.2, 15.3, 15.4_

- [ ] 12. Faculty frontend
  - [ ] 12.1 Add shared frontend pieces
    - Update the `faculty` list in `frontend/src/config/sidebarItems.js` to Dashboard, Courses, Mark Attendance, Marks, Announcements, Timetable, Insights
    - Add `Normal`, `Needs Attention` and `At Risk` styles to `components/StatusBadge.jsx`
    - Create `components/CourseSelect.jsx` fed by `/faculty/me/courses`
    - _Requirements: 14.1, 14.12_

  - [ ] 12.2 Create `pages/faculty/Courses.jsx`
    - Course list; selecting a course loads `/courses/{id}/students` into a `DataTable`
    - _Requirements: 14.3, 14.13_

  - [ ] 12.3 Extend `pages/faculty/MarkAttendance.jsx`
    - Add the dates list from `/attendance/dates` to pick a past date and the summary table with percentages from `/attendance/summary`; keep the existing roster load and save
    - _Requirements: 14.4, 14.5, 14.13, 14.14, 14.15, 14.16_

  - [ ] 12.4 Create `pages/faculty/Marks.jsx`
    - Course, assessment type and total marks inputs, per-student score inputs prefilled from existing marks, field errors for score below 0 or above total with no request sent, results table with total, percentage, grade and published state, "Publish selected type" and "Publish all" buttons showing the published count
    - _Requirements: 14.6, 14.7, 14.8, 14.9, 14.13, 14.14, 14.15, 14.16_

  - [ ] 12.5 Create `pages/faculty/Announcements.jsx`
    - List and create form for the selected course
    - _Requirements: 14.10, 14.13, 14.14, 14.15, 14.16_

  - [ ] 12.6 Create `pages/faculty/Timetable.jsx`
    - Slots from `/faculty/me/timetable` grouped by day in weekday order
    - _Requirements: 14.11, 14.13_

  - [ ] 12.7 Create `pages/faculty/Insights.jsx`
    - Table with attendance %, average marks %, `StatusBadge` and a status filter
    - _Requirements: 14.12, 14.13, 14.16_

  - [ ] 12.8 Register the new routes in `frontend/src/App.jsx`
    - Add `courses`, `marks`, `announcements`, `timetable` and `insights` inside the existing `/faculty` route group wrapped by `ProtectedRoute allowedRoles={['faculty']}`
    - _Requirements: 14.2_

  - [ ] 12.9 Write Vitest tests for the faculty pages
    - Loading, error and 403 states (no data rendered on 403), success message, disabled button while pending, values kept after a failed save, Marks field errors send no request, Insights filter, Timetable grouping, sidebar order, StatusBadge statuses
    - _Requirements: 14.1, 14.9, 14.11, 14.12, 14.13, 14.14, 14.15, 14.16_

- [ ] 13. Final checkpoint - Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

## Notes

- Tasks marked with `*` are optional and can be skipped for a faster MVP
- Each task references specific requirements for traceability
- Run pytest inside `backend/venv` (Python 3.13); run Vitest with `--run`
- Property tests use `hypothesis` with at least 100 examples and a comment `Feature: faculty-portal, Property N: <title>`
- `faculty_courses.py`, `courses.py`, `main.py` and `faculty.py` are edited by several tasks, so those tasks are in different waves

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1"] },
    { "id": 1, "tasks": ["1.2", "2.1", "2.4"] },
    { "id": 2, "tasks": ["1.3", "2.2", "2.3", "2.5", "2.6", "3"] },
    { "id": 3, "tasks": ["4"] },
    { "id": 4, "tasks": ["5.1"] },
    { "id": 5, "tasks": ["5.2", "5.3", "6.1"] },
    { "id": 6, "tasks": ["6.2", "6.3", "6.4", "7.1"] },
    { "id": 7, "tasks": ["7.2", "7.3"] },
    { "id": 8, "tasks": ["7.4", "8.1"] },
    { "id": 9, "tasks": ["8.2"] },
    { "id": 10, "tasks": ["9"] },
    { "id": 11, "tasks": ["10.1"] },
    { "id": 12, "tasks": ["10.2", "11.1", "12.1"] },
    { "id": 13, "tasks": ["12.2", "12.3", "12.4", "12.5", "12.6", "12.7"] },
    { "id": 14, "tasks": ["12.8"] },
    { "id": 15, "tasks": ["12.9"] },
    { "id": 16, "tasks": ["13"] }
  ]
}
```
