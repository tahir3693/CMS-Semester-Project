# Implementation Plan: Hostel Portal

## Overview

Implementation follows the existing layering (router, service, schemas, models) in `backend/app/`. Backend work is Python 3.13 and every backend command (pip, alembic, pytest) runs inside `backend/venv` after `.\venv\Scripts\activate`. Schema changes go through one Alembic migration (`0005`). Work happens on the git branch `spec/hostel-portal`, with small commits and a merge to `main` only after tests pass. Frontend work is React (Vite) under `frontend/src/pages/hostel/`.

## Tasks

- [x] 1. Models and migration
  - Create and switch to git branch `spec/hostel-portal`
  - [x] 1.1 Update SQLAlchemy models
    - `hostel_room.py`: add `building` (String(50), NOT NULL, server default `Main`)
    - `hostel_bed.py`: add `is_unavailable` (Boolean, NOT NULL, server default false)
    - `complaint.py`: add `assigned_to_user_id` (FK users.id, ON DELETE SET NULL), `resolved_at`, `resolution_note`
    - `hostel_allocation.py`: add partial unique index `uq_hostel_allocations_active_application_id` on `application_id` where `active`
    - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.8_

  - [x] 1.2 Write Alembic migration `backend/alembic/versions/0005_hostel_portal.py`
    - `revision = "0005"`, `down_revision = "0004"`; upgrade adds the columns and index, downgrade removes the index first and then the columns
    - Follow the style of `0004_faculty_portal.py`
    - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5, 2.6, 2.7_

  - [x] 1.3 Write migration tests
    - Extend the `test_migrations.py` pattern: upgrade and downgrade with existing rows, defaults applied, no data loss
    - _Requirements: 2.6, 2.7, 14.10_

- [x] 2. Pydantic schemas
  - [x] 2.1 Extend `backend/app/schemas/hostel.py`
    - Add room, bed, allocation, complaint, announcement and detail schemas from the design; write schemas use `extra="forbid"` and trim validators
    - PATCH schemas require at least one supplied field (use `model_fields_set` so `assigned_to_user_id: null` is distinguishable from omitted)
    - `AllocationReleaseIn.active` is `Literal[False]`; `ComplaintPatchIn.status` is `Literal["in_progress", "resolved"]`
    - Extend `HostelDashboardOut` with the new count fields
    - _Requirements: 1.4, 1.5, 3.1, 3.7, 4.1, 4.7, 5.2, 5.3, 6.1, 7.2, 8.7, 9.2, 9.11, 9.13, 10.1, 10.4, 10.5, 11.1_

- [x] 3. Room and bed management
  - [x] 3.1 Implement room/bed service functions in `backend/app/services/hostel.py`
    - `bed_status`, `rooms_with_bed_status` (filters `building`, `bed_status`), `create_room`, `update_room`, `create_bed`, `update_bed`
    - Enforce 409 rules: duplicate room number, capacity below bed count or occupancy, room full of beds, duplicate in-room label, marking an occupied bed unavailable
    - Refactor `count_available_beds` to use `bed_status`
    - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5, 4.1, 4.2, 4.3, 4.4, 4.5, 5.1, 5.2, 5.3, 5.4, 5.5, 5.6_

  - [x] 3.2 Add room and bed endpoints to `backend/app/routers/hostel.py`
    - `POST/GET /hostel/rooms`, `GET/PATCH /hostel/rooms/{room_id}`, `POST /hostel/rooms/{room_id}/beds`, `PATCH /hostel/beds/{bed_id}`
    - All behind `require_role("hostel_admin")`; 404 for unknown ids, 422 for an invalid `bed_status` filter
    - _Requirements: 1.1, 1.2, 1.3, 3.6, 4.6, 5.7, 5.8_

  - [x] 3.3 Write property tests for rooms and beds
    - File: `backend/tests/test_property_hostel_portal.py`, Hypothesis, `max_examples=25`, `deadline=None`
    - [x] 3.3.1 **Property 3: Creating a room always starts at zero occupancy** — **Validates: Requirements 3.1**
    - [x] 3.3.2 **Property 4: Duplicate room number is always rejected** — **Validates: Requirements 3.2**
    - [x] 3.3.3 **Property 5: Partial room update changes only the supplied fields** — **Validates: Requirements 3.3**
    - [x] 3.3.4 **Property 6: Capacity cannot drop below beds or occupancy** — **Validates: Requirements 3.4, 3.5**
    - [x] 3.3.5 **Property 7: Creating a bed always starts available** — **Validates: Requirements 4.1**
    - [x] 3.3.6 **Property 8: A room never gains more beds than its capacity** — **Validates: Requirements 4.2**
    - [x] 3.3.7 **Property 9: Bed labels are unique within a room, not globally** — **Validates: Requirements 4.3**
    - [x] 3.3.8 **Property 10: Partial bed update changes only the supplied fields** — **Validates: Requirements 4.4**
    - [x] 3.3.9 **Property 11: An actively allocated bed cannot be marked unavailable** — **Validates: Requirements 4.5**
    - [x] 3.3.10 **Property 12: Room list is always sorted by building, room number, id** — **Validates: Requirements 5.1**
    - [x] 3.3.11 **Property 13: Room and bed counts always match derived Bed_Status** — **Validates: Requirements 5.2, 5.3, 5.4**
    - [x] 3.3.12 **Property 14: Filters narrow results to exactly the matching subset** (rooms part) — **Validates: Requirements 5.5, 5.6**
    - [x] 3.3.13 **Property 15: Single-room view matches its list entry** — **Validates: Requirements 5.8**

  - [x] 3.4 Write unit tests for room and bed edge cases
    - Unknown room/bed id (404), empty PATCH body (422), invalid `bed_status` (422), 409 cases
    - _Requirements: 3.6, 3.7, 4.6, 4.7, 5.7, 14.8_

- [x] 4. Checkpoint - Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

- [x] 5. Application detail and allocation
  - [x] 5.1 Implement allocation service functions in `backend/app/services/hostel.py`
    - `allocate_bed`: `SELECT ... FOR UPDATE` on bed and room, check all rules, insert, commit; map `IntegrityError` to 409 after rollback; roll back on any failure
    - `release_allocation` (409 if already inactive), allocation listing with `active` filter, application detail builder with active allocation summary
    - _Requirements: 6.1, 7.1, 7.2, 7.3, 7.4, 7.5, 7.6, 7.7, 7.8, 7.9, 7.10, 7.11, 7.12, 7.13, 8.1, 8.2, 8.3, 8.4, 8.6_

  - [x] 5.2 Add application detail and allocation endpoints to the router
    - `GET /hostel/applications/{application_id}`, `POST/GET /hostel/allocations`, `PATCH /hostel/allocations/{allocation_id}`
    - Existing application review endpoint stays unchanged
    - _Requirements: 6.2, 6.3, 6.4, 6.5, 6.6, 6.7, 8.5, 8.7_

  - [x] 5.3 Write property tests for allocation
    - [x] 5.3.1 **Property 16: Application detail reports the correct allocation summary** — **Validates: Requirements 6.1**
    - [x] 5.3.2 **Property 17: A valid allocation request always succeeds and is reported correctly** — **Validates: Requirements 7.2**
    - [x] 5.3.3 **Property 18: Every allocation precondition violation is rejected without side effects** — **Validates: Requirements 7.4, 7.5, 7.6, 7.7, 7.8, 7.9**
    - [x] 5.3.4 **Property 20: Occupancy and allocation invariants hold after any allocate/release sequence** (stateful test, also asserts dashboard invariant) — **Validates: Requirements 7.14, 11.5**
    - [x] 5.3.5 **Property 21: Listing allocations is ordered and projected correctly** — **Validates: Requirements 8.1**
    - [x] 5.3.6 **Property 22: Releasing an Active_Allocation updates its state and the bed's reported status** — **Validates: Requirements 8.3, 8.4**
    - [x] 5.3.7 **Property 23: An already-released allocation cannot be released again** — **Validates: Requirements 8.6**
    - [x] 5.3.8 **Property 24: Release then re-allocate creates a new row and keeps history** — **Validates: Requirements 8.8**
    - [x] 5.3.9 **Property 14: Filters narrow results** (allocations `active` filter) — **Validates: Requirements 8.2**

  - [x] 5.4 Write allocation unit and concurrency tests
    - Double allocation of one bed, over-capacity allocation, same application to two beds (threads, reduced iterations), pending/rejected application and unavailable bed, rollback on insert failure, 404/409/422 cases
    - **Property 19: Concurrent allocations contending for the same resource yield exactly one winner** — **Validates: Requirements 7.12, 7.13**
    - _Requirements: 14.1, 14.2, 14.3, 14.4, 14.5, 14.8_

- [x] 6. Complaints and hostel announcements
  - [x] 6.1 Implement complaint and announcement service functions
    - `list_complaints` (status filter, active-allocation room/bed projection, assignee), `assign_complaint` (assignee must exist and be `hostel_admin`, else 422), `update_complaint_status` (open to in_progress, open or in_progress to resolved with `resolved_at` and note, resolved is final), `create_hostel_announcement` (`course_id` NULL, author from JWT), announcement listing
    - _Requirements: 9.1, 9.2, 9.3, 9.5, 9.6, 9.7, 9.8, 9.9, 9.10, 9.11, 10.1, 10.2, 10.5_

  - [x] 6.2 Add complaint and announcement endpoints to the router
    - `GET /hostel/complaints`, `PATCH /hostel/complaints/{complaint_id}`, `POST/GET /hostel/announcements`
    - 404 for unknown complaint, 422 for invalid `status` filter and empty PATCH
    - _Requirements: 9.4, 9.12, 9.13, 9.14, 10.3, 10.4_

  - [x] 6.3 Write property tests for complaints and announcements
    - [x] 6.3.1 **Property 25: Complaint list is ordered and projected correctly** — **Validates: Requirements 9.1, 9.2**
    - [x] 6.3.2 **Property 26: Assigning a complaint changes only the assignee** — **Validates: Requirements 9.5, 9.6**
    - [x] 6.3.3 **Property 27: An invalid assignee is always rejected without side effects** — **Validates: Requirements 9.7**
    - [x] 6.3.4 **Property 28: Complaint status transitions follow the fixed workflow** — **Validates: Requirements 9.8, 9.9, 9.10, 9.11**
    - [x] 6.3.5 **Property 29: A complaint's status change is immediately visible to the student** — **Validates: Requirements 9.14**
    - [x] 6.3.6 **Property 14: Filters narrow results** (complaints `status` filter) — **Validates: Requirements 9.3**
    - [x] 6.3.7 **Property 30: A valid hostel announcement is created with a derived author and no course** — **Validates: Requirements 10.1, 10.5**
    - [x] 6.3.8 **Property 31: Hostel announcement list is ordered correctly and visible to students** — **Validates: Requirements 10.2, 10.3**
    - [x] 6.3.9 **Property 32: Invalid announcement text is always rejected without side effects** — **Validates: Requirements 10.4**

- [x] 7. Extended dashboard
  - [x] 7.1 Extend `build_hostel_dashboard`
    - Add `total_beds`, `occupied_beds`, `unavailable_beds`, `in_progress_complaints`, `approved_unallocated_applications`; compute each with SQL per request using `bed_status` rules; `available_beds` excludes unavailable beds
    - _Requirements: 11.1, 11.2, 11.3, 11.4_

  - [x] 7.2 Write property and unit tests for the dashboard
    - [x] 7.2.1 **Property 33: Approved-unallocated count matches applications with no active allocation** — **Validates: Requirements 11.3**
    - [x] 7.2.2 **Property 34: Total beds equals the sum of the three status counts** — **Validates: Requirements 11.5**
    - [x] 7.2.3 **Property 35: Dashboard counts move by exactly one on allocate and release** — **Validates: Requirements 11.6, 11.7**
    - [x] 7.2.4 **Property 36: The dashboard never drifts from the database** — **Validates: Requirements 11.8, 11.9**
    - [x] 7.2.5 Unit test dashboard counts after allocation, release, bed creation, bed marked unavailable, application review and complaint status change — _Requirements: 14.9_

- [x] 8. Access control tests
  - [x] 8.1 Write permission tests for every new endpoint
    - **Property 1: Hostel-only access on every new endpoint** — **Validates: Requirements 1.1, 1.2, 1.3**
    - **Property 2: Responses never expose unlisted fields** — **Validates: Requirements 1.4**
    - No token gives 401; student, faculty and system_admin tokens give 403 with no database change; 422 bodies carry no stack trace
    - _Requirements: 1.5, 14.6, 14.11_

- [x] 9. Checkpoint - Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.
  
- [x] 10. Seed data
  - [x] 10.1 Extend `backend/seed.py` idempotently
    - Add a second building, room capacity equal to bed count, at least one unavailable bed, an approved application without allocation, one complaint per status (only for students with an active allocation), one complaint assigned to the demo hostel admin; fictional data only
    - _Requirements: 13.1, 13.2, 13.4_

  - [x] 10.2 Write seed idempotence test
    - Run seed twice and assert no duplicate rooms, beds, allocations, complaints or announcements (follow `test_seed.py`)
    - _Requirements: 13.3_

- [x] 11. Frontend hostel pages
  - [x] 11.1 Register routes and sidebar entries
    - `App.jsx`: routes `/hostel/rooms`, `/hostel/allocation`, `/hostel/complaints`, `/hostel/announcements` inside the existing protected `/hostel` group
    - `frontend/src/config/sidebarItems.js`: add four `hostel_admin` entries
    - _Requirements: 12.1, 12.2, 12.10_

  - [x] 11.2 Build `Rooms.jsx`
    - List rooms with buildings and beds labeled by status; forms to create a room, add a bed and toggle `is_unavailable`
    - Show API `detail` on 409/422, keep form values, reload on success
    - _Requirements: 12.3, 12.8, 12.9_

  - [x] 11.3 Build `Allocation.jsx`
    - List approved unallocated applications and available beds, submit allocation, list active allocations with release action
    - _Requirements: 12.4, 12.8, 12.9_

  - [x] 11.4 Build `Complaints.jsx`
    - List with status filter; controls to assign, set in_progress and resolve with optional note
    - _Requirements: 12.5, 12.8, 12.9_

  - [x] 11.5 Build `Announcements.jsx`
    - List hostel announcements and a post form
    - _Requirements: 12.6, 12.8, 12.9_

  - [x] 11.6 Update `Applications.jsx` with a detail view
    - Show detail fields from the detail endpoint; approve and reject (with reason) only for `pending`
    - _Requirements: 12.7, 12.8, 12.9_

  - [x] 11.7 Write Vitest tests for the new pages
    - Render, form submission, error detail display, reload on success (match `Applications.test.jsx` style)
    - _Requirements: 12.3, 12.4, 12.5, 12.6, 12.7, 12.8, 12.9_

- [x] 12. Update ER diagram
  - [x] 12.1 Update `docs/diagrams/er-diagram.md`
    - Add `hostel_rooms.building`, `hostel_beds.is_unavailable`, `complaints.assigned_to_user_id`, `resolved_at`, `resolution_note`, and the active-application unique index note
    - _Requirements: 2.1, 2.2, 2.3, 2.4_

- [x] 13. Final checkpoint - Ensure all tests pass
  - Run the full backend suite inside `backend/venv` and the frontend tests with `vitest --run`. Ensure all tests pass, ask the user if questions arise.

## Notes

- Tasks marked with `*` are optional and can be skipped for faster MVP
- Each task references specific requirements for traceability
- Backend commands run inside `backend/venv` (Python 3.13); do not create other virtual environments
- Property tests validate universal correctness properties; unit tests cover specific examples and edge cases

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1"] },
    { "id": 1, "tasks": ["1.2", "2.1"] },
    { "id": 2, "tasks": ["1.3", "3.1"] },
    { "id": 3, "tasks": ["3.2"] },
    { "id": 4, "tasks": ["3.3.1", "3.3.2", "3.3.3", "3.3.4", "3.3.5", "3.3.6", "3.3.7", "3.3.8", "3.3.9", "3.3.10", "3.3.11", "3.3.12", "3.3.13", "3.4"] },
    { "id": 5, "tasks": ["4"] },
    { "id": 6, "tasks": ["5.1"] },
    { "id": 7, "tasks": ["5.2"] },
    { "id": 8, "tasks": ["5.3.1", "5.3.2", "5.3.3", "5.3.4", "5.3.5", "5.3.6", "5.3.7", "5.3.8", "5.3.9", "5.4"] },
    { "id": 9, "tasks": ["6.1"] },
    { "id": 10, "tasks": ["6.2"] },
    { "id": 11, "tasks": ["6.3.1", "6.3.2", "6.3.3", "6.3.4", "6.3.5", "6.3.6", "6.3.7", "6.3.8", "6.3.9"] },
    { "id": 12, "tasks": ["7.1"] },
    { "id": 13, "tasks": ["7.2.1", "7.2.2", "7.2.3", "7.2.4", "7.2.5", "8.1"] },
    { "id": 14, "tasks": ["9"] },
    { "id": 15, "tasks": ["10.1", "11.1", "12.1"] },
    { "id": 16, "tasks": ["10.2", "11.2", "11.3", "11.4", "11.5", "11.6"] },
    { "id": 17, "tasks": ["11.7"] },
    { "id": 18, "tasks": ["13"] }
  ]
}
```
