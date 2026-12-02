# Requirements Document

## Introduction

This feature completes the Student Portal on top of the finished db-auth and dashboards specs. It adds seven student capabilities: Profile (view, and edit phone and address only), Courses, Timetable, Results, Announcements, Hostel (application, status, remarks, allocation) and Complaints.

Every endpoint is under `/api/v1/students/me/...`. The student is always derived from the JWT through the existing `get_current_student` dependency, and no endpoint accepts a student identifier in the path, query string or body. All authorization is enforced in the backend.

### Assumptions

- No SDD document exists. `docs/` contains only `docs/diagrams/er-diagram.md`. The use cases here are derived from `product.md`, `structure.md`, `tech.md` and the ER diagram.
- The ER diagram has no phone, address, hostel preference, or complaint timestamp fields. This spec adds them in one Alembic Migration (Requirement 1) and the ER diagram must be updated to match.
- A hostel allocation belongs to a student through `hostel_allocations.application_id` and `hostel_applications.student_id`.
- Out of scope: faculty publishing of marks, hostel admin allocation and complaint handling screens, hostel admin posting of announcements, and the AI assistant. This spec only reads the allocation and complaint status values that those features will write.

### Design decisions fixed by these requirements

- **Already existing behavior is reused, not duplicated**: `GET /api/v1/students/me` (profile), `GET /api/v1/students/me/dashboard` and `GET /api/v1/students/me/attendance` remain unchanged except that the profile response gains `phone` and `address`. The Published_Result and Visible_Announcement definitions are those of the dashboards spec, and the dashboard and the new endpoints use the same query functions.
- **Grade rules**: one service function `calculate_grade` converts a percentage to a letter grade with these thresholds: 85.00 or more is `A`, 70.00 or more is `B`, 60.00 or more is `C`, 50.00 or more is `D`, below 50.00 is `F`. The course percentage is the sum of `score` divided by the sum of `max_score` of the Published_Results of that course, multiplied by 100 and rounded to 2 decimal places.
- **Active application**: a hostel application with status `pending` or `approved` is active. A student with a `rejected` application may apply again.
- **Complaint hostel scope**: complaints are hostel complaints. A complaint can be submitted only by a student who holds an active allocation.
- **Timetable days**: `day_of_week` values are `Monday` to `Sunday`, ordered in that sequence.

## Glossary

- **CMS_API**: The FastAPI backend application serving endpoints under the `/api/v1` prefix.
- **CMS_Frontend**: The React (Vite) single-page application.
- **Student**: A user with role `student` who has a row in `students` linked by `user_id`.
- **Authenticated_User**: The user resolved from the Bearer JWT by `get_current_user`.
- **Enrolled_Course**: A course that has an `enrollments` row for the Student.
- **Published_Result**: A row in `marks` whose `is_published` is true.
- **Grade_Service**: The single backend service module that holds `calculate_grade` and the course percentage calculation.
- **Visible_Announcement**: For a Student, an announcement whose `course_id` is an Enrolled_Course, or whose `course_id` is NULL.
- **Contact_Details**: The `phone` and `address` of a Student.
- **Phone_Number**: Text of 7 to 15 characters after trimming, consisting of digits with an optional leading `+`.
- **Address**: Text of 1 to 255 characters after trimming.
- **Hostel_Preferences**: The fields `preferred_room_type` (one of `single`, `double`, `shared`) and `special_requirements` (optional text of at most 500 characters after trimming).
- **Active_Application**: A `hostel_applications` row of the Student with status `pending` or `approved`.
- **Latest_Application**: The `hostel_applications` row of the Student with the greatest `submitted_at`, ties broken by the greatest `id`.
- **Remarks**: The text in `hostel_applications.rejection_reason`, returned to the student as `remarks`.
- **Active_Allocation**: A `hostel_allocations` row with `active` true whose application belongs to the Student.
- **Complaint_Description**: Text of 1 to 1000 characters after trimming.
- **Complaint_Status**: One of `open`, `in_progress`, `resolved`.
- **Migration**: An Alembic revision under `backend/alembic/versions/`.
- **StatusBadge**: Reusable React component that renders a status value as a colored label.

## Requirements

### Requirement 1: Schema changes

**User Story:** As a developer, I want the schema to store contact details, hostel preferences and complaint timestamps, so that the Student Portal pages have the data they need.

#### Acceptance Criteria

1. THE Migration SHALL add nullable columns `phone` (string, 20 characters) and `address` (string, 255 characters) to the `students` table.
2. THE Migration SHALL add to the `hostel_applications` table a column `preferred_room_type` (string, NOT NULL, default `double`) with a check constraint allowing `single`, `double` and `shared`, and a nullable text column `special_requirements`.
3. THE Migration SHALL add a partial unique index on `hostel_applications.student_id` where `status` is `pending` or `approved`.
4. THE Migration SHALL add to the `complaints` table a column `created_at` of type timestamp with time zone, NOT NULL, with a server default of the current time.
5. THE Migration SHALL set the revision chain so that its `down_revision` is `0002`.
6. WHEN the Migration is downgraded, THE Migration SHALL remove every added column, constraint and index and leave all other columns unchanged.
7. WHEN the Migration is applied to a database that already contains rows, THE Migration SHALL leave existing rows valid, with `preferred_room_type` equal to `double` and `created_at` set to the migration time.
8. THE `Student`, `HostelApplication` and `Complaint` SQLAlchemy models SHALL declare the added columns with the same names, types and defaults as the Migration.
9. THE ER diagram in `docs/diagrams/er-diagram.md` SHALL list the added columns.

### Requirement 2: View own profile

**User Story:** As a student, I want to view my profile, so that I can check my personal and academic details.

#### Acceptance Criteria

1. WHEN an Authenticated_User with role `student` sends GET `/api/v1/students/me`, THE CMS_API SHALL return status 200 with full name, email, roll number, program, `phone` and `address`.
2. THE CMS_API SHALL return `phone` and `address` as null when the Student has not set them.
3. THE CMS_API SHALL exclude `password_hash` from the response.
4. IF the request has a missing, invalid or expired token, THEN THE CMS_API SHALL return status 401.
5. IF the Authenticated_User has a role other than `student`, THEN THE CMS_API SHALL return status 403.
6. IF the Authenticated_User has role `student` and no `students` row is linked to the user, THEN THE CMS_API SHALL return status 404.

### Requirement 3: Edit phone and address only

**User Story:** As a student, I want to update my phone number and address, so that the university can reach me, without being able to change my academic identity.

#### Acceptance Criteria

1. WHEN an Authenticated_User with role `student` sends PATCH `/api/v1/students/me` with a body containing `phone`, `address` or both, THE CMS_API SHALL store the trimmed values for the Student and return status 200 with the updated profile.
2. WHEN a field is omitted from the body, THE CMS_API SHALL leave the stored value of that field unchanged.
3. WHEN a field is sent as null or as an empty string after trimming, THE CMS_API SHALL set the stored value of that field to null.
4. THE CMS_API SHALL validate the body with a Pydantic v2 schema that forbids fields other than `phone` and `address`.
5. IF the body contains any other field, including `full_name`, `email`, `roll_number`, `program`, `role`, `user_id` or `id`, THEN THE CMS_API SHALL return status 422 and SHALL leave the Student unchanged.
6. IF `phone` is not a valid Phone_Number, or `address` is longer than 255 characters after trimming, THEN THE CMS_API SHALL return status 422 and SHALL leave the Student unchanged.
7. IF the body contains neither `phone` nor `address`, THEN THE CMS_API SHALL return status 422.
8. THE CMS_API SHALL update only the `students` row of the Authenticated_User.
9. IF the request has a missing, invalid or expired token, THEN THE CMS_API SHALL return status 401.
10. IF the Authenticated_User has a role other than `student`, THEN THE CMS_API SHALL return status 403.
11. FOR ALL valid Contact_Details, sending PATCH and then GET `/api/v1/students/me` SHALL return the trimmed values that were sent (round-trip property).

### Requirement 4: List enrolled courses

**User Story:** As a student, I want to see my enrolled courses with code, name and faculty, so that I know what I am studying and who teaches it.

#### Acceptance Criteria

1. WHEN an Authenticated_User with role `student` sends GET `/api/v1/students/me/courses`, THE CMS_API SHALL return status 200 with one entry per Enrolled_Course.
2. THE CMS_API SHALL return for each entry the course id, course code, course title and the full name of the faculty member assigned to the course.
3. THE CMS_API SHALL order the entries by course code ascending.
4. THE CMS_API SHALL exclude courses in which the Student is not enrolled.
5. WHEN the Student has no enrollments, THE CMS_API SHALL return status 200 with an empty list.
6. THE CMS_API SHALL exclude the faculty email, `password_hash` and every other field not listed in criterion 2.
7. IF the request has a missing, invalid or expired token, THEN THE CMS_API SHALL return status 401.
8. IF the Authenticated_User has a role other than `student`, THEN THE CMS_API SHALL return status 403.

### Requirement 5: Weekly timetable

**User Story:** As a student, I want a weekly timetable for my enrolled courses, so that I know where to be each day.

#### Acceptance Criteria

1. WHEN an Authenticated_User with role `student` sends GET `/api/v1/students/me/timetable`, THE CMS_API SHALL return status 200 with the `timetable_slots` of every Enrolled_Course.
2. THE CMS_API SHALL return for each slot the day of week, start time, end time, course code and course title.
3. THE CMS_API SHALL order the slots by day of week from Monday to Sunday, then by start time ascending, then by slot id ascending.
4. THE CMS_API SHALL exclude slots of courses in which the Student is not enrolled.
5. WHEN the Student has no Enrolled_Course or the Enrolled_Courses have no slots, THE CMS_API SHALL return status 200 with an empty list.
6. IF the request has a missing, invalid or expired token, THEN THE CMS_API SHALL return status 401.
7. IF the Authenticated_User has a role other than `student`, THEN THE CMS_API SHALL return status 403.

### Requirement 6: Grade calculation

**User Story:** As a student, I want grades calculated by one consistent rule, so that every screen shows the same grade.

#### Acceptance Criteria

1. THE Grade_Service SHALL expose one function `calculate_grade` that accepts a percentage and returns `A` for 85.00 or more, `B` for 70.00 or more, `C` for 60.00 or more, `D` for 50.00 or more, and `F` otherwise.
2. THE Grade_Service SHALL expose one function that accepts a list of score and max score pairs and returns the percentage as the sum of scores divided by the sum of max scores multiplied by 100, rounded to 2 decimal places.
3. WHEN the sum of max scores is 0, THE Grade_Service SHALL return 0.00 as the percentage.
4. THE CMS_API SHALL compute every grade it returns by calling `calculate_grade`.
5. FOR ALL percentages between 0.00 and 100.00 inclusive, THE Grade_Service SHALL return exactly one of `A`, `B`, `C`, `D`, `F`, and a higher percentage SHALL never produce a lower grade (monotonic property).

### Requirement 7: Results (published marks only)

**User Story:** As a student, I want to see course-wise marks and grades for published results, so that I can track my performance without seeing unfinished marks.

#### Acceptance Criteria

1. WHEN an Authenticated_User with role `student` sends GET `/api/v1/students/me/results`, THE CMS_API SHALL return status 200 with a `courses` list containing one entry per Enrolled_Course that has at least one Published_Result of the Student.
2. THE CMS_API SHALL return for each course entry the course id, course code, course title, a list of Published_Results, `total_score`, `total_max_score`, `percentage` and `grade`.
3. THE CMS_API SHALL return for each Published_Result the assessment type, score, max score and `published_at`.
4. THE CMS_API SHALL order the courses by course code ascending and the results within a course by `published_at` ascending then `id` ascending.
5. THE CMS_API SHALL compute `total_score`, `total_max_score` and `percentage` from the Published_Results of the course only.
6. THE CMS_API SHALL exclude every mark whose `is_published` is false from every field of the response, including totals, percentage and grade.
7. WHEN a course has marks and none of them is published, THE CMS_API SHALL omit that course from the response.
8. THE CMS_API SHALL exclude marks of other students and marks of courses in which the Student is not enrolled.
9. WHEN the Student has no Published_Result, THE CMS_API SHALL return status 200 with an empty `courses` list.
10. IF the request has a missing, invalid or expired token, THEN THE CMS_API SHALL return status 401.
11. IF the Authenticated_User has a role other than `student`, THEN THE CMS_API SHALL return status 403.
12. FOR ALL sets of marks of a Student, WHEN `is_published` is false on every mark, THE CMS_API SHALL return an empty `courses` list (invariant: unpublished marks never appear).

### Requirement 8: Announcements

**User Story:** As a student, I want to read university and course announcements that apply to me, so that I do not miss notices.

#### Acceptance Criteria

1. WHEN an Authenticated_User with role `student` sends GET `/api/v1/students/me/announcements`, THE CMS_API SHALL return status 200 with the Visible_Announcements of the Student.
2. THE CMS_API SHALL return for each announcement the id, title, body, created time, and the course code (null when `course_id` is NULL).
3. THE CMS_API SHALL order the announcements by `created_at` descending then `id` descending.
4. THE CMS_API SHALL exclude announcements of courses in which the Student is not enrolled.
5. WHERE the query parameter `limit` is provided with an integer from 1 to 100, THE CMS_API SHALL return at most that many announcements.
6. WHEN the query parameter `limit` is omitted, THE CMS_API SHALL return at most 50 announcements.
7. IF the query parameter `limit` is outside 1 to 100 or is not an integer, THEN THE CMS_API SHALL return status 422.
8. THE CMS_API SHALL exclude the `posted_by_user_id` and every other field not listed in criterion 2.
9. IF the request has a missing, invalid or expired token, THEN THE CMS_API SHALL return status 401.
10. IF the Authenticated_User has a role other than `student`, THEN THE CMS_API SHALL return status 403.

### Requirement 9: Submit a hostel application

**User Story:** As a student, I want to submit a hostel application with my preferences, so that the hostel office can review it.

#### Acceptance Criteria

1. WHEN an Authenticated_User with role `student` sends POST `/api/v1/students/me/hostel/application` with valid Hostel_Preferences and the Student has no Active_Application, THE CMS_API SHALL create a `hostel_applications` row for the Student with status `pending` and return status 201 with the application.
2. THE CMS_API SHALL set `student_id` from the JWT and SHALL accept no student identifier in the path, query string or body.
3. THE CMS_API SHALL validate the body with a Pydantic v2 schema that forbids fields other than `preferred_room_type` and `special_requirements`.
4. IF the Student has an Active_Application, THEN THE CMS_API SHALL return status 409 and SHALL create no `hostel_applications` row.
5. WHEN the Latest_Application of the Student has status `rejected` and the Student has no Active_Application, THE CMS_API SHALL accept a new application.
6. IF two requests to create an application for the same Student arrive concurrently, THEN THE CMS_API SHALL create exactly one `hostel_applications` row with an active status and return status 409 for the other request.
7. IF `preferred_room_type` is missing or not one of `single`, `double`, `shared`, or `special_requirements` is longer than 500 characters after trimming, THEN THE CMS_API SHALL return status 422 and SHALL create no row.
8. IF the body contains `status`, `rejection_reason`, `submitted_at` or any other field outside criterion 3, THEN THE CMS_API SHALL return status 422 and SHALL create no row.
9. IF the request has a missing, invalid or expired token, THEN THE CMS_API SHALL return status 401.
10. IF the Authenticated_User has a role other than `student`, THEN THE CMS_API SHALL return status 403.

### Requirement 10: View hostel application status, remarks and allocation

**User Story:** As a student, I want to see my application status, the remarks from the hostel office and my allocated room and bed, so that I know the outcome and where I live.

#### Acceptance Criteria

1. WHEN an Authenticated_User with role `student` sends GET `/api/v1/students/me/hostel`, THE CMS_API SHALL return status 200 with `application` and `allocation`.
2. THE CMS_API SHALL return in `application` the id, status, `preferred_room_type`, `special_requirements`, `remarks` and `submitted_at` of the Latest_Application, or null when the Student has no application.
3. THE CMS_API SHALL return `remarks` as the Remarks text when the status is `rejected`, and null otherwise.
4. THE CMS_API SHALL return in `allocation` the room number, bed label and `allocated_at` of the Active_Allocation of the Student, or null when the Student has no Active_Allocation.
5. WHEN the Latest_Application has status `approved` and no Active_Allocation exists, THE CMS_API SHALL return `allocation` as null.
6. THE CMS_API SHALL exclude applications, allocations, rooms and beds of other students from the response.
7. THE CMS_API SHALL return `can_apply` as true WHEN the Student has no Active_Application, and false otherwise.
8. IF the request has a missing, invalid or expired token, THEN THE CMS_API SHALL return status 401.
9. IF the Authenticated_User has a role other than `student`, THEN THE CMS_API SHALL return status 403.

### Requirement 11: Submit a hostel complaint

**User Story:** As a student living in the hostel, I want to submit a complaint, so that the hostel office can fix the problem.

#### Acceptance Criteria

1. WHEN an Authenticated_User with role `student` sends POST `/api/v1/students/me/complaints` with a valid Complaint_Description and the Student has an Active_Allocation, THE CMS_API SHALL create a `complaints` row for the Student with status `open` and return status 201 with the complaint.
2. THE CMS_API SHALL set `student_id` from the JWT and SHALL accept no student identifier in the path, query string or body.
3. THE CMS_API SHALL store the trimmed Complaint_Description.
4. THE CMS_API SHALL validate the body with a Pydantic v2 schema that forbids fields other than `description`.
5. IF `description` is missing, empty, whitespace only, or longer than 1000 characters after trimming, THEN THE CMS_API SHALL return status 422 and SHALL create no row.
6. IF the body contains `status`, `student_id` or any other field outside criterion 4, THEN THE CMS_API SHALL return status 422 and SHALL create no row.
7. IF the Student has no Active_Allocation, THEN THE CMS_API SHALL return status 409 with a detail stating that a hostel allocation is required, and SHALL create no row.
8. IF the request has a missing, invalid or expired token, THEN THE CMS_API SHALL return status 401.
9. IF the Authenticated_User has a role other than `student`, THEN THE CMS_API SHALL return status 403.

### Requirement 12: Track hostel complaints

**User Story:** As a student, I want to see my complaints and their status, so that I know whether they are being handled.

#### Acceptance Criteria

1. WHEN an Authenticated_User with role `student` sends GET `/api/v1/students/me/complaints`, THE CMS_API SHALL return status 200 with the complaints of the Student.
2. THE CMS_API SHALL return for each complaint the id, description, Complaint_Status and `created_at`.
3. THE CMS_API SHALL order the complaints by `created_at` descending then `id` descending.
4. THE CMS_API SHALL exclude complaints of other students.
5. WHEN the Student has no complaints, THE CMS_API SHALL return status 200 with an empty list.
6. IF the request has a missing, invalid or expired token, THEN THE CMS_API SHALL return status 401.
7. IF the Authenticated_User has a role other than `student`, THEN THE CMS_API SHALL return status 403.

### Requirement 13: Student data isolation

**User Story:** As a student, I want certainty that no other student can read or change my records, so that my data stays private.

#### Acceptance Criteria

1. THE CMS_API SHALL derive the Student from the JWT for every endpoint added or changed by this spec.
2. WHEN two Students each have data of the same kind, THE CMS_API SHALL return to each Student only that Student's own profile, courses, timetable, results, announcements, hostel application, allocation and complaints.
3. WHEN a request to an endpoint of this spec carries a student identifier in the path, query string or body, THE CMS_API SHALL ignore the identifier for selecting data, and for endpoints with a strict body schema SHALL return status 422.
4. THE CMS_API SHALL return only the fields named in the requirements of this spec and SHALL exclude `password_hash`.
5. THE CMS_API SHALL return JSON error bodies without stack traces for status 401, 403, 404, 409 and 422.

### Requirement 14: Frontend navigation and routes

**User Story:** As a student, I want sidebar links and routes for all portal pages, so that I can reach every feature.

#### Acceptance Criteria

1. WHILE the Authenticated_User has role `student`, THE Sidebar SHALL list Dashboard, Profile, Courses, Timetable, Attendance, Results, Announcements, Hostel and Complaints, using the existing per-role configuration in `frontend/src/config/sidebarItems.js`.
2. THE CMS_Frontend SHALL register routes `/student/profile`, `/student/courses`, `/student/timetable`, `/student/results`, `/student/announcements`, `/student/hostel` and `/student/complaints`, each wrapped by ProtectedRoute with role `student` and rendered inside PortalShell.
3. THE CMS_Frontend SHALL keep the existing routes `/student/dashboard` and `/student/attendance` unchanged.
4. THE CMS_Frontend SHALL load data through the existing `useApiResource` hook and render loading, error, Retry, 403 and 401 states as defined in Requirement 13 of the dashboards spec.
5. THE StatusBadge SHALL render a status value as a labeled badge with a distinct color for each of `pending`, `approved`, `rejected`, `open`, `in_progress` and `resolved`.

### Requirement 15: Profile, Courses and Timetable pages

**User Story:** As a student, I want pages for my profile, courses and timetable, so that I can use the data from the endpoints.

#### Acceptance Criteria

1. THE Student Profile page SHALL call GET `/api/v1/students/me` and render full name, email, roll number, program, phone and address.
2. THE Student Profile page SHALL render full name, email, roll number and program as read-only text and SHALL render only phone and address as editable inputs.
3. WHEN the student selects Save on the Profile page, THE Student Profile page SHALL send PATCH `/api/v1/students/me` with `phone` and `address` only.
4. WHILE the PATCH request is in progress, THE Student Profile page SHALL disable the Save control.
5. IF the PATCH request fails, THEN THE Student Profile page SHALL display the error detail returned by the CMS_API and keep the entered values.
6. WHEN the PATCH request succeeds, THE Student Profile page SHALL display a success message and the saved values.
7. THE Student Courses page SHALL call GET `/api/v1/students/me/courses` and render a DataTable with course code, course title and faculty name, and an empty-state message when the list is empty.
8. THE Student Timetable page SHALL call GET `/api/v1/students/me/timetable` and render slots grouped by day from Monday to Sunday, each with time range, course code and course title, and an empty-state message when the list is empty.

### Requirement 16: Results and Announcements pages

**User Story:** As a student, I want pages for my results and announcements, so that I can review published marks and notices.

#### Acceptance Criteria

1. THE Student Results page SHALL call GET `/api/v1/students/me/results` and render one DashboardCard per course, each with a DataTable of assessment type, score and max score, plus the total, percentage and grade of the course.
2. WHEN the `courses` list is empty, THE Student Results page SHALL render an empty-state message stating that no results are published.
3. THE Student Announcements page SHALL call GET `/api/v1/students/me/announcements` and render each announcement with title, body, created date and a course code label, or a "University" label when the course code is null.
4. WHEN the announcement list is empty, THE Student Announcements page SHALL render an empty-state message.

### Requirement 17: Hostel and Complaints pages

**User Story:** As a student, I want one Hostel page for my application and room and one Complaints page, so that I can apply, see the outcome and report problems.

#### Acceptance Criteria

1. THE Student Hostel page SHALL call GET `/api/v1/students/me/hostel` and render the application status with a StatusBadge, the remarks when present, and the allocated room number and bed label when `allocation` is not null.
2. WHEN `application` is null, THE Student Hostel page SHALL render the text "No application submitted".
3. WHILE `can_apply` is true, THE Student Hostel page SHALL render the application form with a room type select and an optional special requirements textarea.
4. WHILE `can_apply` is false, THE Student Hostel page SHALL render no application form.
5. WHEN the student submits the form, THE Student Hostel page SHALL send POST `/api/v1/students/me/hostel/application`, disable the submit control while the request is in progress, and refresh the page data after success.
6. IF the POST request fails, THEN THE Student Hostel page SHALL display the error detail returned by the CMS_API and keep the entered values.
7. THE Student Complaints page SHALL call GET `/api/v1/students/me/complaints` and render a DataTable with description, a StatusBadge and created date, and an empty-state message when the list is empty.
8. THE Student Complaints page SHALL render a complaint form with a description textarea that limits input to 1000 characters.
9. WHEN the student submits the complaint form, THE Student Complaints page SHALL send POST `/api/v1/students/me/complaints`, disable the submit control while the request is in progress, clear the form and refresh the list after success.
10. IF the POST request fails with status 409, THEN THE Student Complaints page SHALL display the error detail returned by the CMS_API and keep the entered description.

### Requirement 18: Seed data

**User Story:** As a demo presenter, I want the seed script to fill every new student page, so that each page shows data with the demo student accounts.

#### Acceptance Criteria

1. WHEN seed.py runs, THE seed script SHALL set `phone` and `address` for the first demo student and leave them null for at least one other demo student.
2. WHEN seed.py runs, THE seed script SHALL create at least 1 timetable slot for every course that has an enrolled demo student, with slots on at least 3 different days.
3. WHEN seed.py runs, THE seed script SHALL create for the first demo student published marks in at least 2 courses and at least 1 unpublished mark.
4. WHEN seed.py runs, THE seed script SHALL create hostel applications with `preferred_room_type` set, including one approved application with an Active_Allocation for the first demo student, and a rejected application with Remarks for another demo student.
5. WHEN seed.py runs, THE seed script SHALL create at least 2 complaints for the student with an Active_Allocation, with different Complaint_Status values.
6. WHEN seed.py runs a second time against the same database, THE seed script SHALL create no duplicate rows.
7. THE seed script SHALL contain fictional data only.

### Requirement 19: Backend and frontend tests

**User Story:** As a developer, I want automated tests for the new endpoints and pages, so that isolation and publication rules stay correct.

#### Acceptance Criteria

1. THE test suite SHALL contain, for each endpoint added or changed by this spec, a test for the success case with the `student` role.
2. THE test suite SHALL contain, for each endpoint added or changed by this spec, a test that a request without a token returns status 401.
3. THE test suite SHALL contain, for each endpoint added or changed by this spec, a test that a token of each of the roles `faculty`, `hostel_admin` and `system_admin` returns status 403.
4. THE test suite SHALL contain a test that a mark with `is_published` false never appears in the results response, in its course totals, percentage or grade, and a test that a course with only unpublished marks is omitted.
5. THE test suite SHALL contain a test for each endpoint that lists personal data (profile, courses, timetable, results, announcements, hostel, complaints) proving that with two students holding data, each student receives only the own records.
6. THE test suite SHALL contain a test that sending another student's identifier in the path, query string or body does not return or change that student's data.
7. THE test suite SHALL contain tests for Requirement 3: update of phone only, update of address only, clearing a value, rejection of `full_name`, `roll_number`, `email` and `program` with status 422 and unchanged data, and invalid phone with status 422.
8. THE test suite SHALL contain tests for Requirement 9: first application succeeds, second pending application returns 409, application after approval returns 409, application after rejection succeeds, and invalid room type returns 422.
9. THE test suite SHALL contain a test for Requirement 10 that allocation is null before allocation and shows room number and bed label after an active allocation, and null again when the allocation has `active` false.
10. THE test suite SHALL contain tests for Requirement 11: success with an Active_Allocation, 409 without one, 422 for an empty description and for an extra `status` field.
11. THE test suite SHALL contain a test of `calculate_grade` at each boundary (85.00, 84.99, 70.00, 69.99, 60.00, 59.99, 50.00, 49.99) and a property test of monotonicity.
12. THE test suite SHALL contain a test that applying the Migration upgrade and downgrade succeeds on the existing migration test setup.
13. THE test suite SHALL contain Vitest tests that the Profile page sends only `phone` and `address`, that the Results page shows the empty state, and that the Hostel page hides the form when `can_apply` is false.
14. THE test suite SHALL run with pytest inside `backend/venv` using Python 3.13.
