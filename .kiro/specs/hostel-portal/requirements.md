# Requirements Document

## Introduction

This feature completes the Hostel Portal on top of the db-auth, student-portal, faculty-portal and dashboards specs. A Hostel_Admin manages rooms and beds, reviews applications, allocates approved students to beds, handles complaints and publishes hostel announcements. All hostel endpoints are restricted to the `hostel_admin` role, and every dashboard number is computed from the database on each request so that it is correct after every change.

### Already implemented (not repeated here)

- `require_role("hostel_admin")` in `app/core/deps.py`, and the 401 and 403 behavior of the role guard.
- GET `/api/v1/hostel/me`, GET `/api/v1/hostel/dashboard` (`total_rooms`, `available_beds`, `pending_applications`, `open_complaints`), GET `/api/v1/hostel/applications` (with `status` filter) and PATCH `/api/v1/hostel/applications/{id}` (approve, or reject with a Rejection_Reason of 1 to 500 characters; 409 when the application is not pending; approval creates no allocation).
- The tables `hostel_rooms`, `hostel_beds`, `hostel_applications`, `hostel_allocations`, `complaints` and `announcements`, with these constraints: unique `room_number`, `capacity > 0`, unique (`room_id`, `bed_label`), a partial unique index on `hostel_allocations.bed_id` where `active`, and a partial unique index allowing one pending or approved application per student.
- Student endpoints for submitting a hostel application, viewing hostel status and the active allocation, and submitting and listing complaints (a complaint requires an active allocation). The student announcement list already shows announcements whose `course_id` is NULL.
- `app/services/hostel.py` (`count_available_beds`, `build_hostel_dashboard`, `review_application`), `app/schemas/hostel.py`, `app/routers/hostel.py`, the Hostel Dashboard and Applications pages, the `/hostel` route group, the Sidebar component and the seed data for rooms, beds, applications and one hostel announcement.

### What this spec adds

- Room and bed management endpoints, with a building on each room and an unavailable flag on each bed.
- Application detail view, and an allocation service that assigns an approved application to an available bed in one database transaction, plus release of an allocation.
- Complaint listing, assignment, status update and resolution.
- Hostel announcement endpoints.
- Extended dashboard counts that use the new bed rules.
- One Alembic migration, hostel pages for Rooms, Allocation, Complaints and Announcements, Sidebar entries and routes, seed additions, and pytest tests for double allocation, over-capacity and permissions.

### Design decisions fixed by these requirements

- **Documentation diagrams**: `docs/diagrams/` currently contains only `er-diagram.md`. No hostel activity or sequence diagram exists in the repository, so these requirements follow the existing ER diagram, the product steering file and the existing code. The ER diagram is updated by this spec for the new columns.
- **Room and bed model**: a room has a building, a unique room number and a capacity. The capacity is the maximum number of beds and the maximum number of active residents of the room. The existing global uniqueness of `room_number` is kept.
- **Bed status**: a bed is `occupied` when it has an active allocation. Otherwise the bed is `unavailable` when its `is_unavailable` flag is true. Otherwise the bed is `available`. Only available beds can be allocated.
- **Available bed count**: the dashboard `available_beds` value becomes the number of beds with status `available`. This refines the definition used by the dashboards spec, which ignored the unavailable flag.
- **Allocation rules**: an application can be allocated only when its status is `approved` and it has no active allocation. A bed can be allocated only when its status is `available` and its room has fewer active allocations than its capacity. Allocation creates a `hostel_allocations` row with `active` true.
- **Release**: releasing an allocation sets `active` to false and keeps the row as history. The application stays `approved`.
- **Concurrency**: the allocation transaction locks the target bed and its room row (`SELECT ... FOR UPDATE`) before checking the rules, and the existing partial unique index on `hostel_allocations.bed_id` is the final guard. A unique-violation maps to status 409.
- **Complaint workflow**: `open` to `in_progress` to `resolved`. A complaint may also go directly from `open` to `resolved`. A resolved complaint cannot change status again. Assigning a complaint records a Hostel_Admin as the assignee and does not change the status.
- **Complaint columns**: the migration adds a nullable `assigned_to_user_id` (foreign key to `users.id`, `ON DELETE SET NULL`), a nullable `resolved_at` timestamp and a nullable `resolution_note` text column to `complaints`.
- **Hostel announcements**: an announcement with `course_id` NULL posted by a Hostel_Admin. The faculty and student endpoints are unchanged.
- **Out of scope**: deleting rooms, beds, complaints or announcements, editing announcements, student-initiated allocation changes, room swaps, email or SMS notifications, and any AI Assistant change.

## Glossary

- **CMS_API**: The FastAPI backend application serving endpoints under the `/api/v1` prefix.
- **CMS_Frontend**: The React (Vite) single-page application.
- **Hostel_Admin**: A user with role `hostel_admin`.
- **Authenticated_User**: The user resolved from the Bearer JWT by `get_current_user`.
- **Room**: A row in `hostel_rooms` with `building`, `room_number` and `capacity`.
- **Bed**: A row in `hostel_beds` belonging to one Room, with `bed_label` and `is_unavailable`.
- **Bed_Status**: One of `available`, `occupied`, `unavailable`, derived as described in the design decisions.
- **Allocation**: A row in `hostel_allocations` linking one application to one Bed, with `active` and `allocated_at`.
- **Active_Allocation**: An Allocation whose `active` is true.
- **Room_Occupancy**: The number of Active_Allocations whose Bed belongs to a given Room.
- **Application_Status**: One of `pending`, `approved`, `rejected`.
- **Approved_Application**: A `hostel_applications` row with status `approved`.
- **Rejection_Reason**: Text stored in `hostel_applications.rejection_reason`, 1 to 500 characters after trimming whitespace.
- **Complaint_Status**: One of `open`, `in_progress`, `resolved`.
- **Hostel_Announcement**: A row in `announcements` with `course_id` NULL and `posted_by_user_id` equal to the id of a Hostel_Admin.
- **Allocation_Service**: The single backend service function in `app/services/hostel.py` that validates and creates an Allocation inside one database transaction.
- **Hostel_Service**: The backend service module `app/services/hostel.py`.
- **Seed_Script**: The script `backend/seed.py` that creates fictional demo data.
- **Migration**: An Alembic revision under `backend/alembic/versions/`.
- **Hostel_Sidebar_Config**: The `hostel_admin` entry of `frontend/src/config/sidebarItems.js`.

## Requirements

### Requirement 1: Hostel_Admin-only access for all hostel endpoints

**User Story:** As the university, I want every hostel endpoint restricted to hostel admins, so that students, faculty and other roles cannot manage hostel data.

#### Acceptance Criteria

1. THE CMS_API SHALL protect every endpoint added by this spec with `get_current_user` and `require_role("hostel_admin")`.
2. IF a request to an endpoint added by this spec has a missing, invalid or expired token, THEN THE CMS_API SHALL return status 401.
3. IF the Authenticated_User of a request to an endpoint added by this spec has the role `student`, `faculty` or `system_admin`, THEN THE CMS_API SHALL return status 403 and leave all database rows unchanged.
4. THE CMS_API SHALL return no `password_hash` and no field outside the response schemas defined in this spec from any endpoint added by this spec.
5. IF a request body or query parameter violates a Pydantic schema, THEN THE CMS_API SHALL return status 422 without a stack trace.

### Requirement 2: Migration for hostel portal schema changes

**User Story:** As a developer, I want the schema changes in one Alembic migration, so that the database matches the models and can be rolled back.

#### Acceptance Criteria

1. THE Migration SHALL add to `hostel_rooms` a `building` column of type string with a maximum of 50 characters, NOT NULL, with server default `Main`.
2. THE Migration SHALL add to `hostel_beds` a boolean column `is_unavailable`, NOT NULL, with server default false.
3. THE Migration SHALL add to `complaints` a nullable integer column `assigned_to_user_id` with a foreign key to `users.id` and `ON DELETE SET NULL`, a nullable timestamp-with-time-zone column `resolved_at`, and a nullable text column `resolution_note`.
4. THE Migration SHALL add a partial unique index on `hostel_allocations.application_id` where `active` is true.
5. THE Migration SHALL set its `down_revision` to the current head revision `0004`.
6. WHEN the Migration is downgraded, THE Migration SHALL remove the added columns and the added index and leave all other columns unchanged.
7. WHEN the Migration is applied to a database that already contains `hostel_rooms`, `hostel_beds` and `complaints` rows, THE Migration SHALL keep all existing rows, set `building` to `Main` and `is_unavailable` to false for existing rows, and leave the three complaint columns null.
8. THE `HostelRoom`, `HostelBed` and `Complaint` SQLAlchemy models and the `HostelAllocation` index declaration SHALL match the Migration in names, types and defaults.

### Requirement 3: Create and update rooms

**User Story:** As a hostel admin, I want to create and update rooms with a building, room number and capacity, so that the hostel inventory is accurate.

#### Acceptance Criteria

1. WHEN a Hostel_Admin sends POST `/api/v1/hostel/rooms` with `building` (1 to 50 characters after trimming), `room_number` (1 to 20 characters after trimming) and `capacity` (integer from 1 to 20), THE CMS_API SHALL create the Room and return status 201 with the Room including `id`, `building`, `room_number`, `capacity` and `bed_count` equal to 0.
2. IF the `room_number` of a create or update request equals the `room_number` of another Room, THEN THE CMS_API SHALL return status 409 and leave the database unchanged.
3. WHEN a Hostel_Admin sends PATCH `/api/v1/hostel/rooms/{room_id}` with any of `building`, `room_number` or `capacity`, THE CMS_API SHALL update only the supplied fields and return status 200 with the updated Room.
4. IF a PATCH request sets `capacity` below the current number of Beds in the Room, THEN THE CMS_API SHALL return status 409 and leave the Room unchanged.
5. IF a PATCH request sets `capacity` below the current Room_Occupancy, THEN THE CMS_API SHALL return status 409 and leave the Room unchanged.
6. IF the Room identified by `room_id` does not exist, THEN THE CMS_API SHALL return status 404.
7. IF a PATCH request body contains none of `building`, `room_number` and `capacity`, THEN THE CMS_API SHALL return status 422.

### Requirement 4: Create and update beds

**User Story:** As a hostel admin, I want to add beds to a room and mark beds unavailable or available again, so that only usable beds can be allocated.

#### Acceptance Criteria

1. WHEN a Hostel_Admin sends POST `/api/v1/hostel/rooms/{room_id}/beds` with `bed_label` (1 to 20 characters after trimming), THE CMS_API SHALL create the Bed with `is_unavailable` false and return status 201 with the Bed.
2. IF the Room already has a number of Beds equal to its `capacity`, THEN THE CMS_API SHALL return status 409 on a create-bed request and leave the database unchanged.
3. IF the `bed_label` equals the `bed_label` of another Bed in the same Room, THEN THE CMS_API SHALL return status 409 and leave the database unchanged.
4. WHEN a Hostel_Admin sends PATCH `/api/v1/hostel/beds/{bed_id}` with `is_unavailable`, `bed_label` or both, THE CMS_API SHALL update only the supplied fields and return status 200 with the updated Bed including its Bed_Status.
5. IF a PATCH request sets `is_unavailable` to true for a Bed that has an Active_Allocation, THEN THE CMS_API SHALL return status 409 and leave the Bed unchanged.
6. IF the Room identified by `room_id` or the Bed identified by `bed_id` does not exist, THEN THE CMS_API SHALL return status 404.
7. IF a PATCH request body contains neither `is_unavailable` nor `bed_label`, THEN THE CMS_API SHALL return status 422.

### Requirement 5: View rooms and bed status

**User Story:** As a hostel admin, I want to see rooms with their available, occupied and unavailable beds, so that I know where students can be placed.

#### Acceptance Criteria

1. WHEN a Hostel_Admin sends GET `/api/v1/hostel/rooms`, THE CMS_API SHALL return status 200 with a list of Rooms ordered by `building` ascending then `room_number` ascending then `id` ascending.
2. THE CMS_API SHALL return for each Room in the list its `id`, `building`, `room_number`, `capacity`, `occupancy`, `available_beds_count`, `occupied_beds_count`, `unavailable_beds_count` and a `beds` list.
3. THE CMS_API SHALL return for each Bed in `beds` its `id`, `bed_label`, `is_unavailable`, its Bed_Status and, for an occupied Bed, the full name and roll number of the resident student.
4. THE Hostel_Service SHALL derive each Bed_Status from the Allocation and `is_unavailable` rules in the design decisions, in one function used by every endpoint that returns a Bed_Status.
5. WHERE the query parameter `bed_status` is provided with a value of `available`, `occupied` or `unavailable`, THE CMS_API SHALL return only Rooms that contain at least one Bed with that Bed_Status, and SHALL list only the Beds with that Bed_Status in each returned Room.
6. WHERE the query parameter `building` is provided, THE CMS_API SHALL return only Rooms whose `building` equals the supplied value.
7. IF the `bed_status` query parameter has a value other than `available`, `occupied` or `unavailable`, THEN THE CMS_API SHALL return status 422.
8. WHEN a Hostel_Admin sends GET `/api/v1/hostel/rooms/{room_id}` for an existing Room, THE CMS_API SHALL return status 200 with the same fields as one list item, and status 404 for an unknown Room.

### Requirement 6: Application review

**User Story:** As a hostel admin, I want to view an application in detail and approve it, reject it with a reason, or leave it pending, so that students receive a clear decision.

#### Acceptance Criteria

1. WHEN a Hostel_Admin sends GET `/api/v1/hostel/applications/{application_id}` for an existing application, THE CMS_API SHALL return status 200 with `id`, student full name, student roll number, student program, status, Rejection_Reason, `submitted_at`, `preferred_room_type`, `special_requirements` and the active allocation (room building, room number and bed label) or null.
2. IF the application identified by `application_id` does not exist, THEN THE CMS_API SHALL return status 404 on the detail request.
3. WHILE an application has status `pending` and no review request has been received, THE CMS_API SHALL keep the application status `pending`.
4. WHEN a Hostel_Admin approves a pending application through the existing PATCH `/api/v1/hostel/applications/{id}`, THE CMS_API SHALL set the status to `approved` and leave `hostel_allocations` unchanged.
5. WHEN a Hostel_Admin rejects a pending application with a valid Rejection_Reason through the existing PATCH endpoint, THE CMS_API SHALL set the status to `rejected` and store the trimmed Rejection_Reason.
6. IF a PATCH request to review an application sets `status` to `pending`, THEN THE CMS_API SHALL return status 422 and leave the application unchanged.
7. IF a PATCH request reviews an application whose status is `approved` or `rejected`, THEN THE CMS_API SHALL return status 409 and leave the application unchanged.

### Requirement 7: Allocate an approved student to a bed

**User Story:** As a hostel admin, I want to allocate an approved student to an available bed in one safe step, so that no bed is double-booked and no room exceeds its capacity.

#### Acceptance Criteria

1. WHEN a Hostel_Admin sends POST `/api/v1/hostel/allocations` with `application_id` and `bed_id`, THE Allocation_Service SHALL validate all rules in this requirement and create the Allocation inside one database transaction.
2. WHEN the validation succeeds, THE CMS_API SHALL create an Allocation with `active` true and return status 201 with `id`, `application_id`, `bed_id`, room building, room number, bed label, student full name, student roll number, `active` and `allocated_at`.
3. THE Allocation_Service SHALL lock the Bed row and the Room row of the target Bed for the duration of the transaction before evaluating the rules.
4. IF the application identified by `application_id` or the Bed identified by `bed_id` does not exist, THEN THE CMS_API SHALL return status 404 and create no Allocation.
5. IF the application status is not `approved`, THEN THE CMS_API SHALL return status 409 and create no Allocation.
6. IF the application already has an Active_Allocation, THEN THE CMS_API SHALL return status 409 and create no Allocation.
7. IF the Bed already has an Active_Allocation, THEN THE CMS_API SHALL return status 409 and create no second Active_Allocation for that Bed.
8. IF the Bed has `is_unavailable` true, THEN THE CMS_API SHALL return status 409 and create no Allocation.
9. IF the Room_Occupancy of the Bed's Room is greater than or equal to the Room `capacity`, THEN THE CMS_API SHALL return status 409 and create no Allocation.
10. IF the database rejects the insert with a unique-constraint violation, THEN THE CMS_API SHALL roll back the transaction, return status 409 and leave the database unchanged.
11. IF any step of the transaction fails, THEN THE Allocation_Service SHALL roll back every change made by the request.
12. WHEN two requests allocate different applications to the same Bed at the same time, THE CMS_API SHALL create exactly one Active_Allocation for that Bed and return status 409 for the other request.
13. WHEN two requests allocate the same application to different Beds at the same time, THE CMS_API SHALL create exactly one Active_Allocation for that application and return status 409 for the other request.
14. FOR ALL sequences of allocate and release operations, THE CMS_API SHALL keep Room_Occupancy at or below the Room `capacity`, and SHALL keep at most one Active_Allocation per Bed and at most one Active_Allocation per application (invariant property).

### Requirement 8: List allocations and release an allocation

**User Story:** As a hostel admin, I want to list allocations and release a resident's bed, so that the bed becomes available for another student.

#### Acceptance Criteria

1. WHEN a Hostel_Admin sends GET `/api/v1/hostel/allocations`, THE CMS_API SHALL return status 200 with the Allocations ordered by `allocated_at` descending then `id` descending, each with the fields listed in Requirement 7 criterion 2.
2. WHERE the query parameter `active` is provided with the value `true` or `false`, THE CMS_API SHALL return only Allocations whose `active` equals that value.
3. WHEN a Hostel_Admin sends PATCH `/api/v1/hostel/allocations/{allocation_id}` with `active` equal to false for an Active_Allocation, THE CMS_API SHALL set `active` to false, keep the row, and return status 200 with the updated Allocation.
4. WHEN an Allocation is released, THE Hostel_Service SHALL report the Bed as `available` (or `unavailable` when `is_unavailable` is true) and SHALL leave the application status unchanged.
5. IF the Allocation identified by `allocation_id` does not exist, THEN THE CMS_API SHALL return status 404.
6. IF a PATCH request releases an Allocation whose `active` is already false, THEN THE CMS_API SHALL return status 409 and leave the row unchanged.
7. IF a PATCH request sets `active` to true, THEN THE CMS_API SHALL return status 422.
8. WHEN an Allocation is released and then the same Bed is allocated to an Approved_Application, THE CMS_API SHALL create a new Allocation row and keep the released row (round-trip property).

### Requirement 9: Manage complaints

**User Story:** As a hostel admin, I want to list complaints, assign them, change their status and resolve them, so that student issues are handled and tracked.

#### Acceptance Criteria

1. WHEN a Hostel_Admin sends GET `/api/v1/hostel/complaints`, THE CMS_API SHALL return status 200 with the complaints ordered by `created_at` descending then `id` descending.
2. THE CMS_API SHALL return for each complaint its `id`, `status`, `description`, `created_at`, student full name, student roll number, the room number and bed label of the student's Active_Allocation (null when none), `assigned_to` (id and full name of the assignee, or null), `resolved_at` and `resolution_note`.
3. WHERE the query parameter `status` is provided with a value from Complaint_Status, THE CMS_API SHALL return only complaints with that status.
4. IF the `status` query parameter has a value outside Complaint_Status, THEN THE CMS_API SHALL return status 422.
5. WHEN a Hostel_Admin sends PATCH `/api/v1/hostel/complaints/{complaint_id}` with `assigned_to_user_id` equal to the id of a Hostel_Admin, THE CMS_API SHALL store the assignee, keep the complaint status unchanged and return status 200 with the updated complaint.
6. WHEN a Hostel_Admin sends PATCH `/api/v1/hostel/complaints/{complaint_id}` with `assigned_to_user_id` equal to null, THE CMS_API SHALL clear the assignee.
7. IF `assigned_to_user_id` identifies a user that does not exist or whose role is not `hostel_admin`, THEN THE CMS_API SHALL return status 422 and leave the complaint unchanged.
8. WHEN a Hostel_Admin sends PATCH with `status` equal to `in_progress` for a complaint with status `open`, THE CMS_API SHALL set the status to `in_progress` and return status 200.
9. WHEN a Hostel_Admin sends PATCH with `status` equal to `resolved` for a complaint with status `open` or `in_progress`, THE CMS_API SHALL set the status to `resolved`, set `resolved_at` to the current time, store the optional `resolution_note` (at most 500 characters after trimming) and return status 200.
10. IF a PATCH request changes the status of a complaint whose status is `resolved`, THEN THE CMS_API SHALL return status 409 and leave the complaint unchanged.
11. IF a PATCH request sets `status` to `open` or to the current status of the complaint, THEN THE CMS_API SHALL return status 422 and leave the complaint unchanged.
12. IF the complaint identified by `complaint_id` does not exist, THEN THE CMS_API SHALL return status 404.
13. IF a PATCH request body contains none of `status`, `assigned_to_user_id` and `resolution_note`, THEN THE CMS_API SHALL return status 422.
14. WHEN a student sends GET `/api/v1/students/me/complaints` after a Hostel_Admin changed the status of that student's complaint, THE CMS_API SHALL return the new status.

### Requirement 10: Hostel announcements

**User Story:** As a hostel admin, I want to publish hostel announcements, so that residents and applicants see hostel notices.

#### Acceptance Criteria

1. WHEN a Hostel_Admin sends POST `/api/v1/hostel/announcements` with `title` (1 to 200 characters after trimming) and `body` (1 to 5000 characters after trimming), THE CMS_API SHALL create an announcement with `course_id` NULL and `posted_by_user_id` equal to the id of the Authenticated_User, and return status 201 with `id`, `title`, `body` and `created_at`.
2. WHEN a Hostel_Admin sends GET `/api/v1/hostel/announcements`, THE CMS_API SHALL return status 200 with all Hostel_Announcements ordered by `created_at` descending then `id` descending.
3. WHEN a Hostel_Admin creates a Hostel_Announcement, THE CMS_API SHALL include that announcement in the existing student announcement endpoints for every student.
4. IF the `title` or `body` is empty after trimming or exceeds its maximum length, THEN THE CMS_API SHALL return status 422 and create no announcement.
5. THE CMS_API SHALL derive `posted_by_user_id` from the JWT and SHALL accept no author identifier in the request.

### Requirement 11: Dashboard numbers stay correct

**User Story:** As a hostel admin, I want the dashboard totals to match the data after every change, so that I can trust the numbers.

#### Acceptance Criteria

1. WHEN a Hostel_Admin sends GET `/api/v1/hostel/dashboard`, THE CMS_API SHALL return the existing fields `total_rooms`, `available_beds`, `pending_applications` and `open_complaints` and the additional fields `total_beds`, `occupied_beds`, `unavailable_beds`, `in_progress_complaints` and `approved_unallocated_applications`.
2. THE Hostel_Service SHALL compute `available_beds` as the number of Beds with Bed_Status `available`, `occupied_beds` as the number of Beds with Bed_Status `occupied`, and `unavailable_beds` as the number of Beds with Bed_Status `unavailable`.
3. THE Hostel_Service SHALL compute `approved_unallocated_applications` as the number of Approved_Applications that have no Active_Allocation.
4. THE Hostel_Service SHALL compute every dashboard value with SQL queries on each request and SHALL hold no cached count.
5. FOR ALL database states, THE CMS_API SHALL return `total_beds` equal to the sum of `available_beds`, `occupied_beds` and `unavailable_beds` (invariant property).
6. WHEN an Allocation is created, THE CMS_API SHALL return on the next dashboard request `available_beds` reduced by 1, `occupied_beds` increased by 1 and `approved_unallocated_applications` reduced by 1.
7. WHEN an Allocation is released, THE CMS_API SHALL return on the next dashboard request `occupied_beds` reduced by 1 and `available_beds` increased by 1, except that THE CMS_API SHALL increase `unavailable_beds` by 1 instead when the Bed has `is_unavailable` true.
8. WHEN a Bed is created, a Bed `is_unavailable` flag changes, a Room is created, an application is approved or rejected, or a complaint status changes, THE CMS_API SHALL return on the next dashboard request counts that match the database rows.
9. IF a request listed in criteria 6 to 8 returns a non-2xx status, THEN THE CMS_API SHALL return on the next dashboard request the same counts as before that request.

### Requirement 12: Hostel portal pages

**User Story:** As a hostel admin, I want pages for rooms, allocation, complaints and announcements, so that I can do my work in the browser.

#### Acceptance Criteria

1. THE CMS_Frontend SHALL provide the pages `Rooms`, `Allocation`, `Complaints` and `Announcements` under `frontend/src/pages/hostel/` and SHALL register the routes `/hostel/rooms`, `/hostel/allocation`, `/hostel/complaints` and `/hostel/announcements` inside the existing `/hostel` route group protected for `hostel_admin`.
2. THE CMS_Frontend SHALL add entries for the four pages to the Hostel_Sidebar_Config.
3. THE Rooms page SHALL show each Room with its building, room number, capacity and Beds colored or labeled by Bed_Status, and SHALL provide forms to create a Room, add a Bed and toggle `is_unavailable`.
4. THE Allocation page SHALL list Approved_Applications without an Active_Allocation, SHALL list available Beds, SHALL submit an allocation for the selected application and Bed, and SHALL list Active_Allocations with a release action.
5. THE Complaints page SHALL list complaints with a status filter and SHALL provide controls to assign, set `in_progress` and resolve with an optional note.
6. THE Announcements page SHALL list Hostel_Announcements and provide a form to post a new one.
7. THE Applications page SHALL show the detail fields from Requirement 6 criterion 1 for the selected application, and SHALL offer approve and reject (with a reason) actions only for applications with status `pending`.
8. WHEN the CMS_API returns a 409 or 422 response to a hostel page action, THE CMS_Frontend SHALL show the `detail` message from the response and keep the entered form values.
9. WHEN a hostel page action succeeds, THE CMS_Frontend SHALL reload the data shown on that page.
10. THE CMS_Frontend SHALL treat the backend as the only authorization authority and SHALL hide no endpoint from the role checks of the CMS_API.

### Requirement 13: Seed data

**User Story:** As a demonstrator, I want the seed script to cover the new hostel features, so that every hostel page shows data with the demo account.

#### Acceptance Criteria

1. THE Seed_Script SHALL create fictional Rooms in at least two buildings, and the Seed_Script SHALL assign each Room a `capacity` equal to its number of Beds.
2. THE Seed_Script SHALL create at least one Bed with `is_unavailable` true, at least one Approved_Application without an Active_Allocation, and at least one complaint in each Complaint_Status.
3. WHEN the Seed_Script runs twice, THE Seed_Script SHALL create no duplicate Rooms, Beds, Allocations, complaints or announcements.
4. THE Seed_Script SHALL assign one seeded complaint to the demo Hostel_Admin and SHALL create only complaints for students that have an Active_Allocation.

### Requirement 14: Automated tests

**User Story:** As a developer, I want automated tests for the allocation rules and permissions, so that regressions in hostel safety rules are caught.

#### Acceptance Criteria

1. THE test suite SHALL include a test that allocates one Bed to an Approved_Application and then sends a second allocation request for the same Bed with a different Approved_Application, and SHALL assert status 409 and exactly one Active_Allocation for that Bed.
2. THE test suite SHALL include a test that fills a Room to its `capacity` and then sends one more allocation request for another Bed of that Room, and SHALL assert status 409 and Room_Occupancy equal to `capacity`.
3. THE test suite SHALL include a test that sends two allocation requests for the same application to different Beds and SHALL assert that exactly one Active_Allocation exists for the application.
4. THE test suite SHALL include a test that sends allocation requests for an application with status `pending`, `rejected` and for a Bed with `is_unavailable` true, and SHALL assert status 409 and no new Allocation row in each case.
5. THE test suite SHALL include a test that rolls back the transaction when the insert fails, and SHALL assert that no Allocation row exists after the failure.
6. THE test suite SHALL include a test that calls every endpoint added by this spec with no token, with a `student` token, a `faculty` token and a `system_admin` token, and SHALL assert status 401 for the first and status 403 for the other three, with no database change.
7. THE test suite SHALL include a property-based test that applies random sequences of allocate and release operations and asserts the invariant of Requirement 7 criterion 14 and the dashboard invariant of Requirement 11 criterion 5.
8. THE test suite SHALL include tests that assert the status codes 404, 409 and 422 defined in Requirements 3, 4, 8 and 9, and the status transitions of Requirement 9.
9. THE test suite SHALL include a test that asserts the dashboard counts after each of: allocation, release, bed creation, bed marked unavailable, application review and complaint status change.
10. THE test suite SHALL include a test that asserts the Migration upgrades and downgrades without data loss for the existing columns.
11. WHEN a hostel test starts, THE test suite SHALL run against the backend virtual environment `backend/venv` with pytest and the httpx TestClient.
