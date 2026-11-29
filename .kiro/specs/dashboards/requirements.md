# Requirements Document

## Introduction

This feature adds the first working screens of the three role portals on top of the completed db-auth spec: a dashboard for each role and one action page per role.

- Student Portal: Dashboard and Attendance page.
- Faculty Portal: Dashboard and Mark Attendance page.
- Hostel Portal: Dashboard and Applications page.

All data comes from the shared PostgreSQL database. Identity always comes from the JWT of the logged-in user, and no endpoint accepts a client-supplied student or faculty identifier to select whose data is returned. All authorization is enforced in the backend. The feature also adds two schema changes (a published flag on marks and a rejection reason on hostel applications), reusable React components, pytest tests, and seed data so that every dashboard shows data.

### Design decisions fixed by these requirements

- **Published results**: a mark is a published result only when `marks.is_published` is true. The migration adds `is_published` (default false) and `published_at`. Faculty publishing of marks is out of scope for this spec; the seed script sets the flag.
- **Latest 3 results**: ordered by `published_at` descending, then `id` descending.
- **Latest 3 announcements**: announcements with a `course_id` that matches a course the student is enrolled in, plus announcements with a NULL `course_id` (hostel and global announcements). Ordered by `created_at` descending, then `id` descending.
- **Available bed**: a row in `hostel_beds` that has no `hostel_allocations` row with `active` equal to true.
- **Approving an application**: changes the application status only. Creating a hostel allocation is out of scope for this spec.
- **Attendance percentage**: present / total classes x 100, where total classes is the count of attendance records with status present, absent or leave for that scope. It is calculated in one service function and rounded to 2 decimal places. When total classes is 0, the percentage is 0.00.

## Glossary

- **CMS_API**: The FastAPI backend application serving endpoints under the `/api/v1` prefix.
- **CMS_Frontend**: The React (Vite) single-page application.
- **Student**: A user with role `student` who has a row in `students` linked by `user_id`.
- **Faculty_Member**: A user with role `faculty` who has a row in `faculty` linked by `user_id`.
- **Hostel_Admin**: A user with role `hostel_admin`.
- **Authenticated_User**: The user resolved from the Bearer JWT by `get_current_user`.
- **Attendance_Service**: The single backend service module that holds the attendance percentage calculation.
- **Published_Result**: A row in `marks` whose `is_published` is true.
- **Visible_Announcement**: For a Student, an announcement whose `course_id` is a course in which the Student is enrolled, or whose `course_id` is NULL.
- **Available_Bed**: A row in `hostel_beds` with no `hostel_allocations` row that has `active` true.
- **Latest_Application**: For a Student, the `hostel_applications` row with the greatest `submitted_at`, ties broken by the greatest `id`.
- **Assigned_Course**: A course whose `faculty_id` equals the id of the Faculty_Member's `faculty` row.
- **Attendance_Status**: One of `present`, `absent`, `leave`.
- **Application_Status**: One of `pending`, `approved`, `rejected`.
- **Rejection_Reason**: Text stored in `hostel_applications.rejection_reason`, 1 to 500 characters after trimming whitespace.
- **DashboardCard**: Reusable React component that renders a titled content panel.
- **StatCard**: Reusable React component that renders a label and a single value.
- **DataTable**: Reusable React component that renders rows of data from column definitions.
- **Sidebar**: The React navigation component rendered by the portal layout for every role.
- **Migration**: An Alembic revision under `backend/alembic/versions/`.

## Requirements

### Requirement 1: Schema changes for published results and rejection reasons

**User Story:** As a developer, I want the schema to record whether a mark is published and why an application was rejected, so that dashboards show only published results and rejected students see a reason.

#### Acceptance Criteria

1. THE Migration SHALL add a column `is_published` of type boolean, NOT NULL, with default false, to the `marks` table.
2. THE Migration SHALL add a nullable timestamp-with-time-zone column `published_at` to the `marks` table.
3. THE Migration SHALL add a nullable text column `rejection_reason` to the `hostel_applications` table.
4. THE Migration SHALL set the revision chain so that its `down_revision` is the current head revision `0001`.
5. WHEN the Migration is downgraded, THE Migration SHALL remove the three added columns and leave all other columns unchanged.
6. THE `Mark` and `HostelApplication` SQLAlchemy models SHALL declare the added columns with the same names, types and defaults as the Migration.
7. WHEN the Migration is applied to a database that already contains `marks` rows, THE Migration SHALL set `is_published` to false for every existing row.

### Requirement 2: Attendance percentage calculation

**User Story:** As a student or faculty member, I want attendance percentages to be calculated the same way everywhere, so that the numbers shown never disagree.

#### Acceptance Criteria

1. THE Attendance_Service SHALL expose one function that accepts a present count and a total count and returns the percentage as present divided by total multiplied by 100, rounded to 2 decimal places.
2. WHEN the total count is 0, THE Attendance_Service SHALL return 0.00.
3. THE CMS_API SHALL compute every attendance percentage it returns by calling the function in criterion 1.
4. THE Attendance_Service SHALL count records with status `leave` in the total count and not in the present count.
5. FOR ALL non-negative integer pairs where present is less than or equal to total, THE Attendance_Service SHALL return a value between 0.00 and 100.00 inclusive.

### Requirement 3: Student dashboard endpoint

**User Story:** As a student, I want one dashboard call that summarizes my profile, courses, attendance, results, announcements and hostel status, so that I can see my situation at a glance.

#### Acceptance Criteria

1. WHEN an Authenticated_User with role `student` sends GET `/api/v1/students/me/dashboard`, THE CMS_API SHALL return status 200 with a JSON body containing `profile`, `enrolled_courses_count`, `overall_attendance_percentage`, `latest_results`, `latest_announcements` and `hostel_application`.
2. THE CMS_API SHALL derive the Student from the JWT of the Authenticated_User and SHALL accept no student identifier in the path, query string or body of the dashboard request.
3. THE CMS_API SHALL return in `profile` the full name, email, roll number and program of the Student.
4. THE CMS_API SHALL return in `enrolled_courses_count` the number of `enrollments` rows of the Student.
5. THE CMS_API SHALL return in `overall_attendance_percentage` the percentage computed over all attendance records of the Student across all courses.
6. THE CMS_API SHALL return in `latest_results` at most 3 Published_Results of the Student, ordered by `published_at` descending then `id` descending, each with course code, course title, assessment type, score and max score.
7. IF a mark of the Student has `is_published` false, THEN THE CMS_API SHALL exclude that mark from `latest_results`.
8. THE CMS_API SHALL return in `latest_announcements` at most 3 Visible_Announcements, ordered by `created_at` descending then `id` descending, each with title, body, created time and course code (null for a NULL `course_id`).
9. IF an announcement belongs to a course in which the Student is not enrolled, THEN THE CMS_API SHALL exclude that announcement from `latest_announcements`.
10. THE CMS_API SHALL return in `hostel_application` the status and Rejection_Reason of the Latest_Application of the Student, or null when the Student has no application.
11. IF the request has a missing, invalid or expired token, THEN THE CMS_API SHALL return status 401.
12. IF the Authenticated_User has a role other than `student`, THEN THE CMS_API SHALL return status 403.
13. IF the Authenticated_User has role `student` and no `students` row is linked to the user, THEN THE CMS_API SHALL return status 404.

### Requirement 4: Student attendance endpoint

**User Story:** As a student, I want to see my present, absent and leave counts and percentage for each course, so that I know whether my attendance is acceptable.

#### Acceptance Criteria

1. WHEN an Authenticated_User with role `student` sends GET `/api/v1/students/me/attendance`, THE CMS_API SHALL return status 200 with a JSON body containing `overall_attendance_percentage` and a `courses` list.
2. THE CMS_API SHALL include in `courses` one entry for every course in which the Student is enrolled, each with course id, course code, course title, `present_count`, `absent_count`, `leave_count`, `total_classes` and `attendance_percentage`.
3. THE CMS_API SHALL set `total_classes` for a course to the sum of `present_count`, `absent_count` and `leave_count` of that course.
4. WHEN the Student is enrolled in a course that has no attendance records, THE CMS_API SHALL return that course with all counts equal to 0 and `attendance_percentage` equal to 0.00.
5. THE CMS_API SHALL derive the Student from the JWT and SHALL accept no student identifier in the path, query string or body.
6. THE CMS_API SHALL exclude attendance records of other students and of courses in which the Student is not enrolled.
7. IF the request has a missing, invalid or expired token, THEN THE CMS_API SHALL return status 401.
8. IF the Authenticated_User has a role other than `student`, THEN THE CMS_API SHALL return status 403.

### Requirement 5: Faculty dashboard endpoint

**User Story:** As a faculty member, I want a dashboard of my courses, student counts and recent attendance, so that I can see which classes need attention.

#### Acceptance Criteria

1. WHEN an Authenticated_User with role `faculty` sends GET `/api/v1/faculty/me/dashboard`, THE CMS_API SHALL return status 200 with a JSON body containing `assigned_courses`, `total_enrolled_students` and `recent_attendance`.
2. THE CMS_API SHALL derive the Faculty_Member from the JWT and SHALL accept no faculty identifier in the path, query string or body.
3. THE CMS_API SHALL return in `assigned_courses` every Assigned_Course with course id, code, title and `enrolled_students_count`.
4. THE CMS_API SHALL return in `total_enrolled_students` the number of distinct students enrolled in at least one Assigned_Course.
5. THE CMS_API SHALL return in `recent_attendance` one entry per Assigned_Course containing course id, the most recent `attendance_date` recorded for that course, and the `present_count`, `absent_count` and `leave_count` for that date.
6. WHEN an Assigned_Course has no attendance records, THE CMS_API SHALL return its `recent_attendance` entry with `attendance_date` null and all counts equal to 0.
7. THE CMS_API SHALL exclude courses assigned to other Faculty_Members from every field of the response.
8. WHEN a Faculty_Member has no Assigned_Course, THE CMS_API SHALL return status 200 with empty lists and `total_enrolled_students` equal to 0.
9. IF the request has a missing, invalid or expired token, THEN THE CMS_API SHALL return status 401.
10. IF the Authenticated_User has a role other than `faculty`, THEN THE CMS_API SHALL return status 403.
11. IF the Authenticated_User has role `faculty` and no `faculty` row is linked to the user, THEN THE CMS_API SHALL return status 404.

### Requirement 6: Faculty course listing for the Mark Attendance page

**User Story:** As a faculty member, I want the Mark Attendance page to list only my own courses, so that I can choose which class to mark.

#### Acceptance Criteria

1. WHEN an Authenticated_User with role `faculty` sends GET `/api/v1/faculty/me/courses`, THE CMS_API SHALL return status 200 with the list of Assigned_Courses, each with course id, code and title.
2. THE CMS_API SHALL derive the Faculty_Member from the JWT and SHALL accept no faculty identifier in the path, query string or body.
3. IF the request has a missing, invalid or expired token, THEN THE CMS_API SHALL return status 401.
4. IF the Authenticated_User has a role other than `faculty`, THEN THE CMS_API SHALL return status 403.

### Requirement 7: Read course attendance for a date

**User Story:** As a faculty member, I want to load the enrolled students of my course with any attendance already saved for a date, so that I can mark or correct attendance.

#### Acceptance Criteria

1. WHEN an Authenticated_User with role `faculty` sends GET `/api/v1/courses/{course_id}/attendance` with query parameter `date` in the format YYYY-MM-DD for an Assigned_Course, THE CMS_API SHALL return status 200 with the course id, the date, and a list containing one entry per enrolled student.
2. THE CMS_API SHALL return for each enrolled student the student id, roll number, full name, and the saved Attendance_Status for that date, or null when no record exists for that student, course and date.
3. THE CMS_API SHALL order the student entries by roll number ascending.
4. IF the course does not exist, THEN THE CMS_API SHALL return status 404.
5. IF the course exists and is not an Assigned_Course of the Authenticated_User, THEN THE CMS_API SHALL return status 403.
6. IF the `date` parameter is missing or is not a valid calendar date, THEN THE CMS_API SHALL return status 422.
7. IF the request has a missing, invalid or expired token, THEN THE CMS_API SHALL return status 401.
8. IF the Authenticated_User has a role other than `faculty`, THEN THE CMS_API SHALL return status 403.

### Requirement 8: Save course attendance (upsert)

**User Story:** As a faculty member, I want to save present, absent or leave for every enrolled student on a date, and to be able to save again to correct mistakes, so that attendance records stay accurate without duplicates.

#### Acceptance Criteria

1. WHEN an Authenticated_User with role `faculty` sends POST `/api/v1/courses/{course_id}/attendance` with a body containing `attendance_date` and a non-empty `records` list of `student_id` and `status` pairs for an Assigned_Course, THE CMS_API SHALL store one attendance record per pair and return status 200 with the saved records and the counts of created and updated records.
2. WHEN a record already exists for the same student, course and `attendance_date`, THE CMS_API SHALL update the `status` of that record and SHALL NOT create a second record.
3. WHEN the same valid request is sent twice, THE CMS_API SHALL leave the stored attendance records identical to the state after the first request.
4. THE CMS_API SHALL validate the request body with a Pydantic v2 schema in which `status` is one of `present`, `absent`, `leave`.
5. IF the course does not exist, THEN THE CMS_API SHALL return status 404.
6. IF the course exists and is not an Assigned_Course of the Authenticated_User, THEN THE CMS_API SHALL return status 403 and SHALL store no attendance record.
7. IF any `student_id` in `records` is not enrolled in the course, THEN THE CMS_API SHALL return status 422 and SHALL store no attendance record from that request.
8. IF `records` contains the same `student_id` more than once, THEN THE CMS_API SHALL return status 422 and SHALL store no attendance record from that request.
9. IF `records` is empty, `attendance_date` is not a valid calendar date, `attendance_date` is later than the current server date, or a `status` value is not allowed, THEN THE CMS_API SHALL return status 422 and SHALL store no attendance record from that request.
10. THE CMS_API SHALL store or reject all records of one request as a single unit, so that a failed request leaves no partial changes.
11. IF the request has a missing, invalid or expired token, THEN THE CMS_API SHALL return status 401.
12. IF the Authenticated_User has a role other than `faculty`, THEN THE CMS_API SHALL return status 403.

### Requirement 9: Hostel dashboard endpoint

**User Story:** As a hostel admin, I want a dashboard with room, bed, application and complaint totals, so that I can see the current workload.

#### Acceptance Criteria

1. WHEN an Authenticated_User with role `hostel_admin` sends GET `/api/v1/hostel/dashboard`, THE CMS_API SHALL return status 200 with a JSON body containing `total_rooms`, `available_beds`, `pending_applications` and `open_complaints`.
2. THE CMS_API SHALL return in `total_rooms` the number of rows in `hostel_rooms`.
3. THE CMS_API SHALL return in `available_beds` the number of Available_Beds.
4. THE CMS_API SHALL return in `pending_applications` the number of `hostel_applications` rows with status `pending`.
5. THE CMS_API SHALL return in `open_complaints` the number of `complaints` rows with status `open`.
6. IF the request has a missing, invalid or expired token, THEN THE CMS_API SHALL return status 401.
7. IF the Authenticated_User has a role other than `hostel_admin`, THEN THE CMS_API SHALL return status 403.

### Requirement 10: List hostel applications

**User Story:** As a hostel admin, I want to list hostel applications with the applicant and status, so that I can review them.

#### Acceptance Criteria

1. WHEN an Authenticated_User with role `hostel_admin` sends GET `/api/v1/hostel/applications`, THE CMS_API SHALL return status 200 with a list of applications ordered by `submitted_at` descending then `id` descending.
2. THE CMS_API SHALL return for each application the application id, student full name, student roll number, status, Rejection_Reason (null when not rejected) and `submitted_at`.
3. WHERE the query parameter `status` is provided with a value from Application_Status, THE CMS_API SHALL return only applications with that status.
4. IF the query parameter `status` has a value outside Application_Status, THEN THE CMS_API SHALL return status 422.
5. THE CMS_API SHALL exclude `password_hash` and every other field not listed in criterion 2 from the response.
6. IF the request has a missing, invalid or expired token, THEN THE CMS_API SHALL return status 401.
7. IF the Authenticated_User has a role other than `hostel_admin`, THEN THE CMS_API SHALL return status 403.

### Requirement 11: Approve or reject a hostel application

**User Story:** As a hostel admin, I want to approve or reject a pending application, and to give a reason when I reject, so that the student understands the decision.

#### Acceptance Criteria

1. WHEN an Authenticated_User with role `hostel_admin` sends PATCH `/api/v1/hostel/applications/{id}` with `status` equal to `approved` for an application with status `pending`, THE CMS_API SHALL set the application status to `approved`, set Rejection_Reason to null, and return status 200 with the updated application.
2. WHEN an Authenticated_User with role `hostel_admin` sends PATCH `/api/v1/hostel/applications/{id}` with `status` equal to `rejected` and a valid Rejection_Reason for an application with status `pending`, THE CMS_API SHALL set the application status to `rejected`, store the trimmed Rejection_Reason, and return status 200 with the updated application.
3. WHEN an application is approved, THE CMS_API SHALL change the application status only and SHALL NOT create or modify any `hostel_allocations` row.
4. IF `status` is `rejected` and Rejection_Reason is missing, empty, whitespace only, or longer than 500 characters after trimming, THEN THE CMS_API SHALL return status 422 and SHALL leave the application unchanged.
5. IF `status` is a value other than `approved` or `rejected`, THEN THE CMS_API SHALL return status 422 and SHALL leave the application unchanged.
6. IF the application with the given id does not exist, THEN THE CMS_API SHALL return status 404.
7. IF the application status is not `pending`, THEN THE CMS_API SHALL return status 409 and SHALL leave the application unchanged.
8. THE CMS_API SHALL validate the request body with a Pydantic v2 schema.
9. IF the request has a missing, invalid or expired token, THEN THE CMS_API SHALL return status 401.
10. IF the Authenticated_User has a role other than `hostel_admin`, THEN THE CMS_API SHALL return status 403.

### Requirement 12: Reusable frontend components

**User Story:** As a frontend developer, I want shared DashboardCard, StatCard and DataTable components, so that all portals look and behave consistently.

#### Acceptance Criteria

1. THE DashboardCard SHALL render a title, optional description text and child content inside a bordered panel.
2. THE StatCard SHALL render a label and a value, and SHALL render an optional secondary text when one is provided.
3. THE DataTable SHALL render one header cell per column definition and one row per data item, using the column definition to select the displayed value.
4. WHEN the DataTable receives an empty data list, THE DataTable SHALL render an empty-state message instead of rows.
5. WHERE a column definition provides a render function, THE DataTable SHALL use that function to render the cell content.
6. THE DataTable SHALL allow horizontal scrolling inside its own container when its content is wider than the viewport.

### Requirement 13: Loading and error states

**User Story:** As a user, I want clear feedback while data loads or when a request fails, so that I know what the page is doing.

#### Acceptance Criteria

1. WHILE a dashboard or action page is waiting for an API response, THE CMS_Frontend SHALL render a loading indicator in place of the page content.
2. IF an API request fails with a network error or a 5xx status, THEN THE CMS_Frontend SHALL render an error message with a Retry control that repeats the request.
3. IF an API request fails with status 403, THEN THE CMS_Frontend SHALL render a message that the user lacks permission for the page.
4. IF an API request returns status 401, THEN THE CMS_Frontend SHALL clear the stored session and navigate to the login page.
5. IF a save or review action fails, THEN THE CMS_Frontend SHALL display the error detail returned by the CMS_API and keep the entered form values.
6. WHEN a save or review action succeeds, THE CMS_Frontend SHALL display a success message.

### Requirement 14: Sidebar navigation and responsive layout

**User Story:** As a user, I want consistent sidebar navigation for my role and a layout that works on small screens, so that I can reach my pages on any device.

#### Acceptance Criteria

1. THE Sidebar SHALL be one component that receives its list of entries (label and route path) from a per-role configuration.
2. WHILE the Authenticated_User has role `student`, THE Sidebar SHALL list Dashboard and Attendance.
3. WHILE the Authenticated_User has role `faculty`, THE Sidebar SHALL list Dashboard and Mark Attendance.
4. WHILE the Authenticated_User has role `hostel_admin`, THE Sidebar SHALL list Dashboard and Applications.
5. WHEN a Sidebar entry is selected, THE CMS_Frontend SHALL navigate to its route without a full page reload.
6. THE Sidebar SHALL visually mark the entry that matches the current route.
7. WHILE the viewport width is below 768 pixels, THE CMS_Frontend SHALL collapse the Sidebar behind a toggle control.
8. WHILE the viewport width is 768 pixels or more, THE CMS_Frontend SHALL display the Sidebar beside the page content.
9. THE CMS_Frontend SHALL arrange dashboard stat and card grids in 1 column below 640 pixels, 2 columns from 640 pixels, and 3 or more columns from 1024 pixels.
10. THE CMS_Frontend SHALL register routes `/student/dashboard`, `/student/attendance`, `/faculty/dashboard`, `/faculty/attendance`, `/hostel/dashboard` and `/hostel/applications`, each wrapped by ProtectedRoute with the matching role.

### Requirement 15: Student pages

**User Story:** As a student, I want a Dashboard page and an Attendance page, so that I can use the data from the student endpoints.

#### Acceptance Criteria

1. THE Student Dashboard page SHALL call GET `/api/v1/students/me/dashboard` and render the profile card, a StatCard for enrolled courses, a StatCard for overall attendance percentage, a DataTable of latest results, a list of latest announcements, and the hostel application status.
2. WHEN the student has no published results, THE Student Dashboard page SHALL render an empty-state message in the results section.
3. WHEN the student has no hostel application, THE Student Dashboard page SHALL render the text "No application submitted".
4. IF the hostel application is rejected, THEN THE Student Dashboard page SHALL display the Rejection_Reason.
5. THE Student Attendance page SHALL call GET `/api/v1/students/me/attendance` and render a DataTable with course, present, absent, leave, total classes and attendance percentage per course.

### Requirement 16: Faculty pages

**User Story:** As a faculty member, I want a Dashboard page and a Mark Attendance page, so that I can review my courses and record attendance.

#### Acceptance Criteria

1. THE Faculty Dashboard page SHALL call GET `/api/v1/faculty/me/dashboard` and render StatCards for assigned courses and total enrolled students, plus a DataTable of recent attendance per course.
2. THE Mark Attendance page SHALL load the course choices from GET `/api/v1/faculty/me/courses`.
3. WHEN the faculty member selects a course and a date, THE Mark Attendance page SHALL call GET `/api/v1/courses/{course_id}/attendance` and render one row per enrolled student with a present, absent or leave control.
4. WHEN a student has a saved status for the selected date, THE Mark Attendance page SHALL preselect that status.
5. WHEN a student has no saved status for the selected date, THE Mark Attendance page SHALL preselect `present`.
6. WHEN the faculty member selects Save, THE Mark Attendance page SHALL send POST `/api/v1/courses/{course_id}/attendance` with one record per listed student.
7. THE Mark Attendance page SHALL set the maximum selectable date to the current date.
8. WHILE a save request is in progress, THE Mark Attendance page SHALL disable the Save control.

### Requirement 17: Hostel pages

**User Story:** As a hostel admin, I want a Dashboard page and an Applications page, so that I can monitor workload and review applications.

#### Acceptance Criteria

1. THE Hostel Dashboard page SHALL call GET `/api/v1/hostel/dashboard` and render one StatCard each for total rooms, available beds, pending applications and open complaints.
2. THE Hostel Applications page SHALL call GET `/api/v1/hostel/applications` and render a DataTable with applicant name, roll number, status, submitted date and an actions column.
3. WHILE an application has status `pending`, THE Hostel Applications page SHALL render Approve and Reject buttons in the actions column of that row.
4. WHILE an application has a status other than `pending`, THE Hostel Applications page SHALL render no Approve or Reject button in the row.
5. WHEN the hostel admin selects Reject, THE Hostel Applications page SHALL display a Rejection_Reason input and SHALL NOT send the PATCH request until a non-empty reason is entered.
6. WHEN a PATCH request succeeds, THE Hostel Applications page SHALL update the row with the returned status without reloading the full page.
7. WHERE a status filter is chosen, THE Hostel Applications page SHALL request the list with the matching `status` query parameter.

### Requirement 18: Backend tests

**User Story:** As a developer, I want pytest tests for every new endpoint, so that authorization and business rules stay correct.

#### Acceptance Criteria

1. THE test suite SHALL contain, for each endpoint added by this spec, a test for the success case with the expected role.
2. THE test suite SHALL contain, for each endpoint added by this spec, a test that a request without a token returns status 401.
3. THE test suite SHALL contain, for each endpoint added by this spec, a test that a token of each other role returns status 403.
4. THE test suite SHALL contain a test that a faculty member receives status 403 when reading or saving attendance for a course assigned to a different faculty member, and that no attendance record is stored.
5. THE test suite SHALL contain a test that saving attendance twice for the same student, course and date results in exactly one attendance record holding the second status.
6. THE test suite SHALL contain tests for the rules of Requirement 3 criteria 6 to 9 (published filter, limit of 3, ordering, announcement scope).
7. THE test suite SHALL contain tests for Requirement 11: approve, reject with reason, reject without reason (422), unknown id (404), already reviewed (409), and no allocation row created on approval.
8. THE test suite SHALL contain a test that the available beds count excludes beds with an active allocation and includes beds whose allocation has `active` false.
9. THE test suite SHALL contain a test of the attendance percentage function covering a total of 0, `leave` records, and a rounding case.
10. THE test suite SHALL contain a test that applying the Migration upgrade and downgrade succeeds on the existing migration test setup.
11. THE test suite SHALL run with pytest inside `backend/venv` using Python 3.13.

### Requirement 19: Seed data

**User Story:** As a demo presenter, I want the seed script to fill every dashboard, so that each portal shows meaningful data with the demo accounts.

#### Acceptance Criteria

1. WHEN seed.py runs, THE seed script SHALL create for the first demo student at least 4 published marks and at least 1 unpublished mark, with distinct `published_at` values.
2. WHEN seed.py runs, THE seed script SHALL create at least 4 announcements visible to the first demo student with distinct `created_at` values, including at least 1 course announcement for an enrolled course, 1 announcement with a NULL `course_id`, and 1 course announcement for a course in which that student is not enrolled.
3. WHEN seed.py runs, THE seed script SHALL create attendance records so that each demo student has records with a mix of `present`, `absent` and `leave` in at least one course.
4. WHEN seed.py runs, THE seed script SHALL create hostel applications with each of the statuses `pending`, `approved` and `rejected`, where the rejected application has a Rejection_Reason.
5. WHEN seed.py runs, THE seed script SHALL create at least 1 room with beds, at least 1 active allocation, and at least 1 bed with no active allocation.
6. WHEN seed.py runs, THE seed script SHALL create at least 1 complaint with status `open` and at least 1 with status `resolved`.
7. WHEN seed.py runs a second time against the same database, THE seed script SHALL create no duplicate rows.
8. THE seed script SHALL contain fictional data only.
