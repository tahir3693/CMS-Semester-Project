# Requirements Document

## Introduction

This feature completes the Faculty Portal on top of the db-auth, student-portal and dashboards specs. Faculty members manage only the courses assigned to them: class lists, attendance review and correction, marks entry and publishing, course announcements, a teaching timetable, and a student performance view.

### Already implemented (not repeated here)

- `get_current_faculty`, `get_assigned_course` (404 for an unknown course, 403 for a course of another faculty member) and `require_role` in `app/core/deps.py`.
- GET `/api/v1/faculty/me`, GET `/api/v1/faculty/me/dashboard`, GET `/api/v1/faculty/me/courses`.
- GET and POST `/api/v1/courses/{course_id}/attendance` (roster for one date and upsert of one date, future dates rejected, atomic save). POST already corrects past attendance.
- `app/services/attendance.py` (`attendance_percentage`, `summarize`) and `app/services/grade.py` (`calculate_grade`, `course_percentage`).
- The `marks` table with `is_published` and `published_at`, and the student Results endpoint that returns Published_Marks only.
- The `announcements` table (nullable `course_id`) and the student announcement endpoints that already show an announcement to students enrolled in its course.
- Faculty Dashboard and Mark Attendance pages, the `/faculty/dashboard` and `/faculty/attendance` routes, and the Sidebar component.

### What this spec adds

- Class list, per-student attendance summary, marks entry with validation, marks publishing, course announcements, teaching timetable and student performance endpoints.
- One Alembic migration that adds a unique constraint and allowed-values check on `marks`.
- One service function that computes totals, percentage and grade, and one service function that classifies performance status.
- Faculty pages for Courses, Marks, Announcements, Timetable and Insights, plus Sidebar entries and routes.
- pytest tests for permission and validation rules, and seed additions.

### Design decisions fixed by these requirements

- **Assessment types**: `quiz`, `assignment`, `midterm`, `final`. One mark row exists per student, course and assessment type.
- **Marks vocabulary**: "obtained marks" is stored in `marks.score` and "total marks" in `marks.max_score`. API fields use `score` and `max_score`.
- **Course totals and grade**: total obtained is the sum of `score`, total possible is the sum of `max_score`, percentage is total obtained divided by total possible multiplied by 100 rounded to 2 decimals, and grade comes from the existing grade thresholds. This is computed in one service function that wraps `course_percentage` and `calculate_grade`.
- **Publishing**: new and updated marks are unpublished. Publishing is by PATCH, per course, optionally limited to one assessment type. Updating a mark that is already published keeps it published.
- **Faculty view of marks**: Faculty_Members see published and unpublished marks of their own courses. Students see Published_Marks only (already implemented).
- **Performance status rule** (documented in code):
  - At Risk: attendance percentage below 75, or average marks percentage below 50.
  - Needs Attention (when not At Risk): attendance percentage from 75 up to but excluding 80, or average marks percentage from 50 up to but excluding 60.
  - Normal: all other cases.
  - A metric with no data (no attendance records, or no marks) is null and is not evaluated. A student with no data for both metrics is Normal.
- **Average marks**: the marks percentage of one student in one course over all entered marks, published or not, computed with `course_percentage`.
- **Decision support only**: the performance view never changes data.
- **Out of scope**: AI Assistant page, editing or deleting announcements, deleting marks, unpublishing marks, and any hostel or student feature.

## Glossary

- **CMS_API**: The FastAPI backend application serving endpoints under the `/api/v1` prefix.
- **CMS_Frontend**: The React (Vite) single-page application.
- **Faculty_Member**: A user with role `faculty` who has a row in `faculty` linked by `user_id`.
- **Authenticated_User**: The user resolved from the Bearer JWT by `get_current_user`.
- **Assigned_Course**: A course whose `faculty_id` equals the id of the Faculty_Member's `faculty` row.
- **Enrolled_Student**: A student with an `enrollments` row for the course.
- **Assessment_Type**: One of `quiz`, `assignment`, `midterm`, `final`.
- **Mark_Record**: A row in `marks` for one student, one course and one Assessment_Type, with `score` (obtained marks) and `max_score` (total marks).
- **Published_Mark**: A Mark_Record whose `is_published` is true.
- **Marks_Service**: The single backend service function that computes total obtained, total possible, percentage and grade from Mark_Records, using `course_percentage` and `calculate_grade` from `app/services/grade.py`.
- **Attendance_Service**: The backend service module in `app/services/attendance.py` that holds the attendance percentage calculation.
- **Performance_Service**: The single backend service function that classifies a student as Normal, Needs Attention or At Risk from an attendance percentage and a marks percentage.
- **Performance_Status**: One of `Normal`, `Needs Attention`, `At Risk`.
- **Course_Announcement**: A row in `announcements` whose `course_id` is not NULL.
- **Teaching_Slot**: A `timetable_slots` row of an Assigned_Course.
- **Migration**: An Alembic revision under `backend/alembic/versions/`.
- **Faculty_Sidebar_Config**: The `faculty` entry of `frontend/src/config/sidebarItems.js`.

## Requirements

### Requirement 1: Course access control for all faculty course endpoints

**User Story:** As a faculty member, I want the system to let me act only on my own courses, so that other faculty members' records stay protected.

#### Acceptance Criteria

1. THE CMS_API SHALL resolve the Faculty_Member of every endpoint added by this spec from the JWT of the Authenticated_User and SHALL accept no faculty identifier in the path, query string or body.
2. THE CMS_API SHALL protect every endpoint added by this spec with the `get_assigned_course` dependency for course-scoped paths and with `get_current_faculty` for `/faculty/me` paths.
3. IF a course in the path does not exist, THEN THE CMS_API SHALL return status 404.
4. IF a course in the path exists and is not an Assigned_Course of the Authenticated_User, THEN THE CMS_API SHALL return status 403 and SHALL change no data.
5. IF the request has a missing, invalid or expired token, THEN THE CMS_API SHALL return status 401.
6. IF the Authenticated_User has a role other than `faculty`, THEN THE CMS_API SHALL return status 403.
7. IF the Authenticated_User has role `faculty` and no `faculty` row is linked to the user, THEN THE CMS_API SHALL return status 404.
8. THE CMS_API SHALL exclude `password_hash` and every field not listed in the requirement of the endpoint from every response.

### Requirement 2: Schema changes for marks

**User Story:** As a developer, I want the database to enforce one mark per student, course and assessment type, so that marks entry is idempotent and consistent.

#### Acceptance Criteria

1. THE Migration SHALL add a unique constraint on `marks` over `student_id`, `course_id` and `assessment_type`.
2. THE Migration SHALL add a check constraint on `marks` that allows `assessment_type` values `quiz`, `assignment`, `midterm` and `final` only.
3. THE Migration SHALL add a check constraint on `marks` that requires `score` greater than or equal to 0, `max_score` greater than 0 and `score` less than or equal to `max_score`.
4. THE Migration SHALL set its `down_revision` to the current head revision.
5. WHEN the Migration is downgraded, THE Migration SHALL remove the three added constraints and leave all other schema objects unchanged.
6. THE `Mark` SQLAlchemy model SHALL declare the same constraints with the same names as the Migration.
7. WHEN the Migration is applied to a database that already contains seeded `marks` rows, THE Migration SHALL succeed without modifying any row.

### Requirement 3: Class list for an assigned course

**User Story:** As a faculty member, I want to see the students enrolled in each of my courses, so that I know my class.

#### Acceptance Criteria

1. WHEN an Authenticated_User with role `faculty` sends GET `/api/v1/courses/{course_id}/students` for an Assigned_Course, THE CMS_API SHALL return status 200 with one entry per Enrolled_Student.
2. THE CMS_API SHALL return for each Enrolled_Student the student id, roll number, full name, email, program and semester, and no other user field.
3. THE CMS_API SHALL order the entries by roll number ascending then student id ascending.
4. WHEN an Assigned_Course has no Enrolled_Student, THE CMS_API SHALL return status 200 with an empty list.
5. THE CMS_API SHALL exclude students who are not enrolled in the course.

### Requirement 4: View attendance percentage per student

**User Story:** As a faculty member, I want to see each student's attendance counts and percentage for my course, so that I can spot poor attendance.

#### Acceptance Criteria

1. WHEN an Authenticated_User with role `faculty` sends GET `/api/v1/courses/{course_id}/attendance/summary` for an Assigned_Course, THE CMS_API SHALL return status 200 with the course id, `total_classes_held` and one entry per Enrolled_Student.
2. THE CMS_API SHALL return for each Enrolled_Student the student id, roll number, full name, `present_count`, `absent_count`, `leave_count`, `total_classes` and `attendance_percentage`.
3. THE CMS_API SHALL set `total_classes_held` to the number of distinct `attendance_date` values that have at least one attendance record for the course.
4. THE CMS_API SHALL compute every `attendance_percentage` by calling the Attendance_Service percentage function with the present count and total classes of that student in that course.
5. WHEN an Enrolled_Student has no attendance record in the course, THE CMS_API SHALL return that student with all counts equal to 0 and `attendance_percentage` equal to 0.00.
6. THE CMS_API SHALL order the entries by roll number ascending.

### Requirement 5: List recorded attendance dates

**User Story:** As a faculty member, I want to see which dates already have attendance for my course, so that I can open and correct a past date.

#### Acceptance Criteria

1. WHEN an Authenticated_User with role `faculty` sends GET `/api/v1/courses/{course_id}/attendance/dates` for an Assigned_Course, THE CMS_API SHALL return status 200 with the distinct `attendance_date` values of the course ordered from newest to oldest.
2. THE CMS_API SHALL return for each date the `present_count`, `absent_count` and `leave_count` of that date.
3. WHEN an Assigned_Course has no attendance record, THE CMS_API SHALL return status 200 with an empty list.

### Requirement 6: Correct past attendance

**User Story:** As a faculty member, I want to correct the status of a student on a past date, so that attendance records stay accurate.

#### Acceptance Criteria

1. WHEN an Authenticated_User with role `faculty` sends POST `/api/v1/courses/{course_id}/attendance` for an Assigned_Course with an `attendance_date` earlier than the current server date and a record for a student who already has attendance on that date, THE CMS_API SHALL update the status of the existing record and SHALL NOT create a second record.
2. WHEN a correction changes a status, THE CMS_API SHALL reflect the corrected status in the `attendance_percentage` returned by the summary endpoint of Requirement 4 for the corrected student.
3. IF the `attendance_date` is later than the current server date, THEN THE CMS_API SHALL return status 422 and SHALL store no record.
4. THE CMS_API SHALL leave the attendance records of students not listed in `records` unchanged.

### Requirement 7: Enter and update marks

**User Story:** As a faculty member, I want to enter marks for quiz, assignment, midterm and final for my students, so that results are recorded.

#### Acceptance Criteria

1. WHEN an Authenticated_User with role `faculty` sends POST `/api/v1/courses/{course_id}/marks` for an Assigned_Course with a body containing `assessment_type`, `max_score` and a non-empty `records` list of `student_id` and `score` pairs, THE CMS_API SHALL store one Mark_Record per pair and return status 200 with the saved records and the counts of created and updated records.
2. WHEN a Mark_Record already exists for the same student, course and `assessment_type`, THE CMS_API SHALL update `score` and `max_score` of that record and SHALL NOT create a second record.
3. WHEN a new Mark_Record is created, THE CMS_API SHALL set `is_published` to false and `published_at` to null.
4. WHEN an existing unpublished Mark_Record is updated, THE CMS_API SHALL keep `is_published` false.
5. WHEN an existing Published_Mark is updated, THE CMS_API SHALL keep `is_published` true and keep its `published_at`.
6. WHEN the same valid request is sent twice, THE CMS_API SHALL leave the stored Mark_Records identical to the state after the first request.
7. THE CMS_API SHALL validate the request body with a Pydantic v2 schema in which `assessment_type` is an Assessment_Type, `max_score` is a number greater than 0 with at most 2 decimal places and not greater than 1000, and each `score` is a number with at most 2 decimal places.
8. IF any `score` is greater than `max_score`, THEN THE CMS_API SHALL return status 422 and SHALL store no Mark_Record from that request.
9. IF any `score` is less than 0, THEN THE CMS_API SHALL return status 422 and SHALL store no Mark_Record from that request.
10. IF `max_score` is less than or equal to 0, `assessment_type` is not an Assessment_Type, or `records` is empty, THEN THE CMS_API SHALL return status 422 and SHALL store no Mark_Record from that request.
11. IF any `student_id` in `records` is not an Enrolled_Student of the course, THEN THE CMS_API SHALL return status 422 and SHALL store no Mark_Record from that request.
12. IF `records` contains the same `student_id` more than once, THEN THE CMS_API SHALL return status 422 and SHALL store no Mark_Record from that request.
13. THE CMS_API SHALL store or reject all records of one request as a single unit, so that a failed request leaves no partial changes.

### Requirement 8: View marks with totals and grades

**User Story:** As a faculty member, I want to see every student's marks, total, percentage and grade, so that I can review results before publishing.

#### Acceptance Criteria

1. WHEN an Authenticated_User with role `faculty` sends GET `/api/v1/courses/{course_id}/marks` for an Assigned_Course, THE CMS_API SHALL return status 200 with one entry per Enrolled_Student.
2. THE CMS_API SHALL return for each Enrolled_Student the student id, roll number, full name, the list of that student's Mark_Records of the course (assessment type, `score`, `max_score`, `is_published`, `published_at`), `total_score`, `total_max_score`, `percentage` and `grade`.
3. THE CMS_API SHALL compute `total_score`, `total_max_score`, `percentage` and `grade` for every entry by calling the Marks_Service.
4. THE Marks_Service SHALL compute `percentage` with `course_percentage` and `grade` with `calculate_grade` from `app/services/grade.py` and SHALL NOT duplicate their logic.
5. THE Marks_Service SHALL include published and unpublished Mark_Records of the course in the totals returned to the Faculty_Member.
6. WHEN an Enrolled_Student has no Mark_Record, THE CMS_API SHALL return that student with an empty marks list, `total_score` 0, `total_max_score` 0, `percentage` 0.00 and `grade` `F`.
7. THE CMS_API SHALL order the entries by roll number ascending.
8. FOR ALL lists of Mark_Records with `score` between 0 and `max_score`, THE Marks_Service SHALL return a `percentage` between 0.00 and 100.00 inclusive.

### Requirement 9: Publish marks

**User Story:** As a faculty member, I want marks to stay hidden from students until I publish them, so that I can check them first.

#### Acceptance Criteria

1. WHEN an Authenticated_User with role `faculty` sends PATCH `/api/v1/courses/{course_id}/marks/publish` for an Assigned_Course, THE CMS_API SHALL set `is_published` to true and `published_at` to the current server time on every unpublished Mark_Record of the course and return status 200 with the number of marks published.
2. WHERE the request body contains `assessment_type`, THE CMS_API SHALL publish only the unpublished Mark_Records of the course with that Assessment_Type.
3. WHEN a Mark_Record is already published, THE CMS_API SHALL leave its `published_at` unchanged.
4. WHEN the same publish request is sent twice, THE CMS_API SHALL return 0 as the number of marks published in the second response and leave all Mark_Records identical to the state after the first request.
5. WHEN a course has no unpublished Mark_Record matching the request, THE CMS_API SHALL return status 200 with 0 marks published.
6. IF `assessment_type` in the body is not an Assessment_Type, THEN THE CMS_API SHALL return status 422 and SHALL change no Mark_Record.
7. WHILE a Mark_Record has `is_published` false, THE CMS_API SHALL exclude that Mark_Record from every student endpoint (results, dashboard latest results).
8. WHEN a Mark_Record is published, THE CMS_API SHALL include that Mark_Record in the Results endpoint of each Enrolled_Student concerned and in no other student's response.
9. THE CMS_API SHALL change no Mark_Record of a course other than the course in the path.

### Requirement 10: Course announcements

**User Story:** As a faculty member, I want to post announcements to my course, so that enrolled students see them.

#### Acceptance Criteria

1. WHEN an Authenticated_User with role `faculty` sends POST `/api/v1/courses/{course_id}/announcements` for an Assigned_Course with a `title` and a `body`, THE CMS_API SHALL create a Course_Announcement with that `course_id`, with `posted_by_user_id` equal to the id of the Authenticated_User, and return status 201 with the created announcement.
2. THE CMS_API SHALL validate the request body with a Pydantic v2 schema in which `title` is 1 to 200 characters and `body` is 1 to 5000 characters after trimming whitespace.
3. IF `title` or `body` is missing, empty, whitespace only, or longer than the allowed length, THEN THE CMS_API SHALL return status 422 and SHALL create no announcement.
4. WHEN an Authenticated_User with role `faculty` sends GET `/api/v1/courses/{course_id}/announcements` for an Assigned_Course, THE CMS_API SHALL return status 200 with the Course_Announcements of that course ordered by `created_at` descending then `id` descending.
5. WHEN a Course_Announcement is created, THE CMS_API SHALL include it in the announcement endpoints of each Enrolled_Student of that course.
6. IF a student is not enrolled in the course of a Course_Announcement, THEN THE CMS_API SHALL exclude that announcement from the announcement endpoints of that student.
7. THE CMS_API SHALL set `course_id` of every announcement created by this endpoint to the course in the path and SHALL accept no `course_id` in the body.

### Requirement 11: Teaching timetable

**User Story:** As a faculty member, I want to see my weekly teaching timetable, so that I know when and which course I teach.

#### Acceptance Criteria

1. WHEN an Authenticated_User with role `faculty` sends GET `/api/v1/faculty/me/timetable`, THE CMS_API SHALL return status 200 with the Teaching_Slots of every Assigned_Course.
2. THE CMS_API SHALL return for each Teaching_Slot the course id, course code, course title, day of week, start time and end time.
3. THE CMS_API SHALL order the slots by weekday from Monday to Sunday, then start time ascending, then slot id ascending.
4. THE CMS_API SHALL exclude Teaching_Slots of courses assigned to other Faculty_Members.
5. WHEN a Faculty_Member has no Teaching_Slot, THE CMS_API SHALL return status 200 with an empty list.

### Requirement 12: Performance status classification

**User Story:** As a faculty member, I want a simple, documented status for each student, so that I can see who needs help.

#### Acceptance Criteria

1. THE Performance_Service SHALL accept an attendance percentage and an average marks percentage, either of which may be null, and return one Performance_Status.
2. IF the attendance percentage is below 75 or the average marks percentage is below 50, THEN THE Performance_Service SHALL return `At Risk`.
3. IF the Performance_Service does not return `At Risk` and the attendance percentage is at least 75 and below 80, or the average marks percentage is at least 50 and below 60, THEN THE Performance_Service SHALL return `Needs Attention`.
4. IF neither criterion 2 nor criterion 3 applies, THEN THE Performance_Service SHALL return `Normal`.
5. WHEN an input percentage is null, THE Performance_Service SHALL skip the rule for that input.
6. THE Performance_Service SHALL define the thresholds 75, 80, 50 and 60 as named constants and SHALL document the rule of criteria 2 to 4 in a docstring.
7. THE CMS_API SHALL compute every Performance_Status by calling the Performance_Service and SHALL NOT repeat the rule elsewhere.
8. FOR ALL attendance percentages and average marks percentages between 0 and 100, THE Performance_Service SHALL return `At Risk` if and only if the attendance percentage is below 75 or the average marks percentage is below 50.
9. FOR ALL pairs of inputs, THE Performance_Service SHALL return the same Performance_Status when called twice with the same inputs.

### Requirement 13: Student performance view

**User Story:** As a faculty member, I want to see each student's attendance percentage, average marks and status for my course, so that I can identify students at risk.

#### Acceptance Criteria

1. WHEN an Authenticated_User with role `faculty` sends GET `/api/v1/courses/{course_id}/performance` for an Assigned_Course, THE CMS_API SHALL return status 200 with the course id and one entry per Enrolled_Student.
2. THE CMS_API SHALL return for each Enrolled_Student the student id, roll number, full name, `attendance_percentage`, `average_marks_percentage` and `status`.
3. THE CMS_API SHALL compute `attendance_percentage` with the Attendance_Service and `average_marks_percentage` with the Marks_Service.
4. WHEN an Enrolled_Student has no attendance record in the course, THE CMS_API SHALL return `attendance_percentage` as null.
5. WHEN an Enrolled_Student has no Mark_Record in the course, THE CMS_API SHALL return `average_marks_percentage` as null.
6. THE CMS_API SHALL return `status` from the Performance_Service.
7. WHERE the query parameter `status` is provided with a Performance_Status, THE CMS_API SHALL return only entries with that status.
8. IF the query parameter `status` has a value outside Performance_Status, THEN THE CMS_API SHALL return status 422.
9. THE CMS_API SHALL change no data when serving the performance view.
10. THE CMS_API SHALL order the entries by roll number ascending.

### Requirement 14: Faculty frontend pages and navigation

**User Story:** As a faculty member, I want pages for my courses, marks, announcements, timetable and insights, so that I can use every portal feature from the browser.

#### Acceptance Criteria

1. THE Faculty_Sidebar_Config SHALL list Dashboard, Courses, Mark Attendance, Marks, Announcements, Timetable and Insights, in that order.
2. THE CMS_Frontend SHALL register the routes `/faculty/courses`, `/faculty/marks`, `/faculty/announcements`, `/faculty/timetable` and `/faculty/insights` under the existing faculty route group, each wrapped by ProtectedRoute with role `faculty`.
3. THE Faculty Courses page SHALL call GET `/api/v1/faculty/me/courses` and, on selecting a course, GET `/api/v1/courses/{course_id}/students`, and SHALL render the class list in a DataTable.
4. THE Mark Attendance page SHALL load the dates from GET `/api/v1/courses/{course_id}/attendance/dates` and SHALL load the roster of a selected past date so that statuses can be corrected and saved.
5. THE Mark Attendance page SHALL render the attendance percentage of each student from GET `/api/v1/courses/{course_id}/attendance/summary`.
6. THE Faculty Marks page SHALL let the faculty member choose a course, an Assessment_Type and a total marks value, enter obtained marks per student, and save with POST `/api/v1/courses/{course_id}/marks`.
7. THE Faculty Marks page SHALL display total, percentage, grade and publication state per student from GET `/api/v1/courses/{course_id}/marks`.
8. WHEN the faculty member selects Publish, THE Faculty Marks page SHALL send PATCH `/api/v1/courses/{course_id}/marks/publish` and display the number of marks published.
9. IF an obtained mark entered in the Faculty Marks page is greater than the total marks or less than 0, THEN THE Faculty Marks page SHALL display a field error and SHALL NOT send the request.
10. THE Faculty Announcements page SHALL list and create Course_Announcements for a selected course.
11. THE Faculty Timetable page SHALL call GET `/api/v1/faculty/me/timetable` and render the slots grouped by day.
12. THE Faculty Insights page SHALL call GET `/api/v1/courses/{course_id}/performance`, render attendance percentage, average marks percentage and a StatusBadge for each student, and offer a filter by Performance_Status.
13. WHILE an API request of a Faculty page is in progress, THE CMS_Frontend SHALL render the existing loading indicator, and WHEN the request fails, THE CMS_Frontend SHALL render the existing error, 403 and 401 behaviors of the shared request-state components.
14. WHEN a save, publish or post action succeeds, THE CMS_Frontend SHALL display a success message, and WHEN it fails, THE CMS_Frontend SHALL display the error detail returned by the CMS_API and keep the entered values.
15. WHILE a save, publish or post request is in progress, THE CMS_Frontend SHALL disable the control that sent the request.
16. IF the CMS_API returns status 403 for a Faculty page request, THEN THE CMS_Frontend SHALL display the permission message and SHALL NOT render data from the response.

### Requirement 15: Backend tests

**User Story:** As a developer, I want pytest tests for the permission and validation rules, so that faculty authorization and marks rules stay correct.

#### Acceptance Criteria

1. THE test suite SHALL contain, for each endpoint added by this spec, a test for the success case with the expected role.
2. THE test suite SHALL contain, for each endpoint added by this spec, a test that a request without a token returns status 401.
3. THE test suite SHALL contain, for each endpoint added by this spec, a test that a student token and a hostel_admin token each return status 403.
4. THE test suite SHALL contain, for each course-scoped endpoint added by this spec, a test that a faculty member of another course receives status 403 and that no row is created, changed or published, and a test that an unknown course id returns status 404.
5. THE test suite SHALL contain tests that marks entry rejects `score` greater than `max_score`, negative `score`, `max_score` of 0, an unknown `assessment_type`, a student not enrolled, a duplicated student and an empty `records` list, each with status 422 and no stored mark.
6. THE test suite SHALL contain a test that entering marks twice for the same student, course and assessment type results in exactly one Mark_Record holding the second values.
7. THE test suite SHALL contain tests that marks stay unpublished after entry, that a student request does not return them before publishing, that publishing makes them visible only to students enrolled in that course, and that a second publish publishes 0 marks.
8. THE test suite SHALL contain a test of the Marks_Service covering no marks, a mix of published and unpublished marks, a rounding case and the grade boundaries 50, 60, 70 and 85.
9. THE test suite SHALL contain tests of the Performance_Service for the boundaries 74.99, 75, 79.99, 80, 49.99, 50, 59.99 and 60, for null inputs, and a property-based test of the At Risk rule of Requirement 12 criterion 8.
10. THE test suite SHALL contain tests that a course announcement is visible to an enrolled student and not visible to a student of another course.
11. THE test suite SHALL contain tests that the timetable endpoint returns only the slots of the Authenticated_User's courses and orders them by weekday then start time.
12. THE test suite SHALL contain tests that the performance endpoint returns the expected status for seeded students and that its `status` filter returns 422 for an unknown value.
13. THE test suite SHALL contain a test that correcting a past attendance date updates the record, creates no second record and changes the attendance summary percentage.
14. THE test suite SHALL contain a test that applying the Migration upgrade and downgrade succeeds on the existing migration test setup.
15. THE test suite SHALL run with pytest inside `backend/venv` using Python 3.13.

### Requirement 16: Seed data

**User Story:** As a demo presenter, I want the seed script to fill every faculty page, so that the demo faculty account shows meaningful data end to end.

#### Acceptance Criteria

1. WHEN seed.py runs, THE seed script SHALL create for the first demo faculty course at least one Mark_Record of each Assessment_Type for at least one student, with at least one published and at least one unpublished Mark_Record.
2. WHEN seed.py runs, THE seed script SHALL create enrolled students in the first demo faculty course whose seeded data yield at least one student for each Performance_Status.
3. WHEN seed.py runs, THE seed script SHALL create at least one Course_Announcement per course and at least two Teaching_Slots for the first demo faculty.
4. WHEN seed.py is run twice, THE seed script SHALL create no duplicate Mark_Record, announcement or Teaching_Slot.
5. THE seed script SHALL create fictional data only.
