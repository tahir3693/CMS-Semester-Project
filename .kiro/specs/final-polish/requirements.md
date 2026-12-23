# Requirements Document

## Introduction

This feature is the final review and polish pass over the University CMS before submission. It audits the existing FastAPI backend (`backend/app/routers`: auth, students, faculty, courses, marks, announcements, hostel, ai) and the React frontend (`frontend/src/pages/student`, `faculty`, `hostel`, `auth`) against the steering rules (tech, structure, product), and fixes the issues found. It covers six areas: security review, test coverage, UI polish, seed data and demo accounts, a demo script, and README updates.

Current state found during inspection: all routers use `require_role(...)`, `get_current_student`, `get_current_faculty` or `get_assigned_course`; the student endpoints live under `/students/me`; `main.py` reads `CORS_ORIGINS` and defaults to the Vite dev origins; `backend/seed.py` creates one admin, two faculty, one hostel admin and ten students; `docs/` has only `diagrams/`; the README still describes only the `spec/db-auth` branch; and the frontend has shared components `ResourceState`, `DataTable`, `StatusBadge`, `StatCard`, `PortalShell`, `Sidebar` and `Navbar`.

## Glossary

- **CMS**: The University Campus Management System, consisting of the Backend and the Frontend.
- **Backend**: The FastAPI application in `backend/app`.
- **Frontend**: The React/Vite application in `frontend/src`.
- **Endpoint**: A route registered under `/api/v1`, excluding `/health` and `/api/v1/auth/login`, which are the only public routes.
- **Role_Guard**: The dependency `require_role(...)`, or a dependency that internally applies it (`get_current_student`, `get_current_faculty`, `get_assigned_course`).
- **Private_Data**: Any data tied to a specific user, student, faculty member, course roster, hostel application, allocation, complaint or AI chat log.
- **Security_Audit**: The review of every Endpoint against the non-negotiable rules in the tech steering file.
- **Audit_Report**: The file `docs/security-audit.md` recording the result of the Security_Audit per Endpoint.
- **Test_Suite**: The pytest tests in `backend/tests` and the Vitest tests in `frontend/src`.
- **Seed_Script**: `backend/seed.py`.
- **Demo_Accounts_Doc**: The file `docs/demo-accounts.md`.
- **Demo_Script_Doc**: The file `docs/demo-script.md`.
- **README**: The file `README.md` in the project root.
- **Mobile_Width**: A viewport width of 375 pixels.
- **Resource_State**: The shared Frontend component (`ResourceState.jsx`) that renders loading, error and empty states.
- **Demo_Flow**: The end-to-end scenario in Requirement 8.

## Requirements

### Requirement 1: Authentication and role guard coverage

**User Story:** As a project owner, I want every private Endpoint protected by authentication and the correct role guard, so that no user can reach data outside their role.

#### Acceptance Criteria

1. THE Security_Audit SHALL list every Endpoint with its HTTP method, path, Role_Guard and allowed roles in the Audit_Report.
2. WHEN a request without a valid JWT is sent to an Endpoint, THE Backend SHALL respond with status 401.
3. WHEN a request with a valid JWT whose role is not allowed for an Endpoint is sent to that Endpoint, THE Backend SHALL respond with status 403.
4. IF the Security_Audit finds an Endpoint that returns or modifies Private_Data without a Role_Guard, THEN THE Backend SHALL be changed so that the Endpoint applies the Role_Guard for the allowed roles.
5. WHEN a faculty user requests a course that is not assigned to that faculty user, THE Backend SHALL respond with status 403.
6. THE Backend SHALL restrict `POST /api/v1/courses/{course_id}/announcements` to the faculty role assigned to the course.
7. THE Backend SHALL restrict `/api/v1/ai/ask` to the student, faculty and hostel_admin roles.

### Requirement 2: Client-supplied identity and ownership

**User Story:** As a student, I want my records to be reachable only through my own login, so that changing an ID in a URL never exposes another student's data.

#### Acceptance Criteria

1. THE Backend SHALL derive the student identity for every `/api/v1/students/me` Endpoint from the JWT.
2. THE Backend SHALL derive the faculty identity for every `/api/v1/faculty/me` Endpoint and `/api/v1/faculty/me/courses` from the JWT.
3. THE Security_Audit SHALL confirm that no student-scoped or faculty-scoped Endpoint accepts a user ID, student ID or faculty ID from the request path, query or body to select Private_Data.
4. WHEN a request body contains a `user_id`, `student_id` or `faculty_id` field on a student-scoped Endpoint, THE Backend SHALL ignore the field and use the identity from the JWT.
5. WHEN a student requests a hostel application, complaint or allocation that belongs to another student, THE Backend SHALL not return that record.
6. WHEN a hostel_admin or faculty user accesses an Endpoint reserved for another role, THE Backend SHALL respond with status 403.

### Requirement 3: Secrets and configuration

**User Story:** As a project owner, I want all secrets kept out of source control, so that the repository can be shared safely.

#### Acceptance Criteria

1. THE Security_Audit SHALL confirm that no database URL, JWT secret, Gemini API key or password hash is hard-coded in `backend/app`, `frontend/src` or `docs`.
2. THE CMS SHALL list `.env` in `.gitignore` and document every required variable in `.env.example`.
3. THE `.env.example` file SHALL contain only placeholder values.
4. WHEN a Backend response is serialized, THE Backend SHALL exclude `password_hash` from the response body.
5. IF an unhandled exception occurs, THEN THE Backend SHALL respond with status 500 and the body `{"detail": "Internal server error"}` without a stack trace.
6. WHERE the demo passwords appear in the Seed_Script, THE Demo_Accounts_Doc and the README, THE CMS SHALL label them as fictional demo credentials.

### Requirement 4: CORS restriction

**User Story:** As a project owner, I want cross-origin access limited to the Frontend, so that other websites cannot call the API from a browser.

#### Acceptance Criteria

1. THE Backend SHALL allow cross-origin requests only from the origins listed in the `CORS_ORIGINS` environment variable.
2. WHEN `CORS_ORIGINS` is empty or unset, THE Backend SHALL allow only `http://localhost:5173` and `http://127.0.0.1:5173`.
3. WHEN a request carries an `Origin` header that is not in the allowed list, THE Backend SHALL omit the `Access-Control-Allow-Origin` header from the response.
4. THE Backend SHALL not use the wildcard origin `*`.
5. THE Backend SHALL restrict `allow_methods` and `allow_headers` to the methods and headers that the Frontend uses (`GET`, `POST`, `PATCH`, `OPTIONS`; `Authorization`, `Content-Type`).

### Requirement 5: Backend test coverage for permissions and validation

**User Story:** As a developer, I want a passing test suite that covers permissions and validation for every Endpoint, so that regressions are caught before submission.

#### Acceptance Criteria

1. WHEN `pytest` is run inside `backend/venv`, THE Test_Suite SHALL finish with zero failures and zero errors.
2. THE Test_Suite SHALL include, for every Endpoint, a test that sends no token and expects status 401.
3. THE Test_Suite SHALL include, for every Endpoint, a test that sends a token of each disallowed role and expects status 403.
4. THE Test_Suite SHALL include a test that a student cannot read another student's attendance, results, hostel application or complaints by any request parameter.
5. THE Test_Suite SHALL include a test that a faculty user receives status 403 for the attendance, marks, announcements and performance Endpoints of an unassigned course.
6. THE Test_Suite SHALL include validation tests that expect status 422 for malformed input, covering login, attendance upsert, marks upsert, hostel application, hostel review, room and bed creation, allocation, complaint and `/ai/ask`.
7. THE Test_Suite SHALL include a test that the CORS configuration rejects an unlisted origin.
8. THE Test_Suite SHALL include a test that no response body from any Endpoint contains the key `password_hash`.
9. IF a test fails because of a defect in the Backend, THEN THE Backend SHALL be corrected so that the test passes without weakening the test.
10. WHEN `npm test -- --run` is run in `frontend`, THE Test_Suite SHALL finish with zero failures.

### Requirement 6: UI layout, responsiveness and states

**User Story:** As a user on any device, I want a consistent, responsive interface with clear loading, empty and error states, so that the application is easy to use and understand.

#### Acceptance Criteria

1. THE Frontend SHALL render every page in `pages/student`, `pages/faculty` and `pages/hostel` inside the shared `PortalShell` layout with the same navbar, sidebar and page-title structure.
2. WHILE the viewport width is Mobile_Width, THE Frontend SHALL render every page without horizontal page scrolling.
3. WHILE the viewport width is Mobile_Width, THE Sidebar SHALL be collapsed behind a toggle control that opens and closes the navigation.
4. WHILE the viewport width is Mobile_Width, THE Frontend SHALL render wide tables inside a horizontally scrollable container.
5. WHILE a page is waiting for an API response, THE Frontend SHALL display a loading indicator through Resource_State.
6. WHEN an API response returns an empty list, THE Frontend SHALL display an empty-state message that names the missing items and, where an action exists, how to create them.
7. IF an API request fails with a network error, THEN THE Frontend SHALL display the message "Cannot reach the server. Check your connection and try again." with a retry control.
8. IF an API request fails with status 401, THEN THE Frontend SHALL clear the stored token and redirect to the login page.
9. IF an API request fails with status 403, THEN THE Frontend SHALL display a message that the user is not allowed to view the resource.
10. IF an API request fails with status 404 or 422, THEN THE Frontend SHALL display the message supplied by the `detail` field of the response, or a generic friendly message when the detail is not a string.
11. IF an API request fails with status 500 or above, THEN THE Frontend SHALL display a generic message and omit technical details.
12. WHEN a form submission is in progress, THE Frontend SHALL disable the submit control and show a pending label.
13. WHEN a user attempts to open a route that belongs to another role, THE Frontend SHALL redirect to that user's own dashboard.

### Requirement 7: Seed data and demo accounts

**User Story:** As a presenter, I want a complete fictional dataset and a list of demo accounts, so that every feature can be demonstrated end to end.

#### Acceptance Criteria

1. WHEN `python seed.py` is run in `backend/` after `alembic upgrade head`, THE Seed_Script SHALL create at least one account for each of the roles student, faculty, hostel_admin and system_admin.
2. WHEN the Seed_Script is run twice, THE Seed_Script SHALL produce the same row counts in every table as after the first run.
3. THE Seed_Script SHALL create fictional data for users, students, faculty, courses, enrollments, attendance, marks, timetable_slots, announcements, hostel_rooms, hostel_beds, hostel_applications, hostel_allocations and complaints.
4. THE Seed_Script SHALL create at least one student with no hostel application, so that the Demo_Flow can submit a new application.
5. THE Seed_Script SHALL create hostel rooms with at least one vacant bed, so that the Demo_Flow can allocate a bed.
6. THE Seed_Script SHALL create attendance below 75 percent for at least one student, so that the AI assistant attendance answer shows a shortfall.
7. THE Seed_Script SHALL create at least one course with unpublished marks, so that the Demo_Flow can publish marks.
8. THE Seed_Script SHALL use only fictional names and the reserved domain `cms.example.test`.
9. THE Demo_Accounts_Doc SHALL list one demo account per role with email, password, role and landing portal.
10. THE Demo_Accounts_Doc SHALL state that the data is fictional and that the accounts exist only after the Seed_Script is run.
11. THE Demo_Accounts_Doc SHALL match the accounts created by the Seed_Script.

### Requirement 8: Demo script

**User Story:** As a presenter, I want a step-by-step demo script, so that I can show the full workflow without improvising.

#### Acceptance Criteria

1. THE Demo_Script_Doc SHALL be located at `docs/demo-script.md`.
2. THE Demo_Script_Doc SHALL list the preconditions: database migrated, seed script run, Backend and Frontend running, and a valid `GEMINI_API_KEY` set.
3. THE Demo_Script_Doc SHALL describe, in order, these steps with the account, page, action and expected result of each:
   1. a student applies for a hostel bed;
   2. the hostel admin approves the application;
   3. the hostel admin allocates a room and bed to the student;
   4. the student sees the allocated room on the Hostel page;
   5. a faculty user marks attendance for a course;
   6. the faculty user enters and publishes marks;
   7. the student sees the attendance and the published marks;
   8. the student asks the AI assistant an attendance question and receives an answer.
4. THE Demo_Script_Doc SHALL include one example question for the AI assistant and the expected form of the answer.
5. THE Demo_Script_Doc SHALL include a reset procedure that returns the database to the seeded state before a repeated demonstration.
6. WHEN the steps of the Demo_Script_Doc are followed on freshly seeded data, THE CMS SHALL complete every step without error.
7. IF the Gemini API is unavailable, THEN THE Demo_Script_Doc SHALL describe the fallback message that the AI assistant returns.

### Requirement 9: README

**User Story:** As a new developer or examiner, I want accurate setup, run and test instructions, so that I can run the project without help.

#### Acceptance Criteria

1. THE README SHALL describe the project, its three portals and the AI Campus Assistant.
2. THE README SHALL list the prerequisites: Python 3.13, Node.js 18 or later and PostgreSQL.
3. THE README SHALL give backend setup commands that use `backend/venv`, install `requirements.txt`, apply `alembic upgrade head` and run `python seed.py`.
4. THE README SHALL give the `uvicorn` command and the Frontend `npm install` and `npm run dev` commands, with the resulting URLs.
5. THE README SHALL document every variable in `.env.example` and the Frontend `VITE_API_URL` variable.
6. THE README SHALL give the backend `pytest` command and the Frontend `npm test -- --run` command.
7. THE README SHALL link to `docs/demo-accounts.md`, `docs/demo-script.md`, `docs/security-audit.md` and the ER diagram.
8. THE README SHALL remove the statement that the repository branch contains only the database and authentication work.
9. THE README SHALL include a project structure overview that matches the steering structure file.
