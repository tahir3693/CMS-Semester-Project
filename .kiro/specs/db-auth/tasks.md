# Implementation Plan: db-auth

## Overview

This plan implements Spec 1 (`spec/db-auth`): the shared PostgreSQL schema with Alembic migrations, the root-anchored settings loader, bcrypt and JWT security, `get_current_user` and `require_role` guards, the minimal auth, students, faculty and hostel endpoints, an idempotent seed script, and the React auth shell (login, `AuthContext`, `ProtectedRoute`, dashboard shells). Implementation language is Python 3.11+ (FastAPI, SQLAlchemy 2.x, Pydantic v2) for the backend and JavaScript (React, Vite, Tailwind) for the frontend, as stated in the design. No portal business features are built here.

## Tasks

- [ ] 1. Set up backend project structure and configuration
  - [ ] 1.1 Create the backend directory layout and dependency files
    - Create `backend/app/{routers,models,schemas,services,ai,core}/` with `__init__.py` files, `backend/tests/`, `backend/alembic/`, and `docs/diagrams/`
    - Create `backend/requirements.txt` (fastapi, uvicorn, sqlalchemy, alembic, psycopg2-binary, pydantic, pydantic-settings, bcrypt, PyJWT, pytest, httpx, hypothesis)
    - Create `.env.example` with placeholders for `DATABASE_URL`, `JWT_SECRET`, `JWT_EXPIRE_MINUTES`, `GEMINI_API_KEY`
    - Verify `.gitignore` lists `.env`, `.venv`, `node_modules`, `__pycache__`
    - _Requirements: 2.4, 2.5, 9.1, 9.2_

  - [ ] 1.2 Implement `Settings_Loader` in `backend/app/core/config.py`
    - Pydantic `BaseSettings` with `database_url`, `jwt_secret`, `jwt_expire_minutes` (default 60), `gemini_api_key`
    - Resolve the root `.env` from the file location, not the working directory
    - Catch `ValidationError` at startup and re-raise a single-line error naming the missing setting
    - _Requirements: 2.1, 2.6, 2.7, 4.4, 4.5_

  - [ ]* 1.3 Write unit tests for `Settings_Loader`
    - Loads from the root `.env` regardless of the current working directory
    - Parametrized over `DATABASE_URL`, `JWT_SECRET`, `GEMINI_API_KEY`: a missing value raises an error naming it
    - _Requirements: 2.1, 2.7_

- [ ] 2. Implement database layer, models and migrations
  - [ ] 2.1 Create `backend/app/database.py`
    - SQLAlchemy 2 engine, `SessionLocal`, declarative `Base`, and the `get_db` dependency built from `Settings_Loader.database_url`
    - Do not call `Base.metadata.create_all()` anywhere
    - _Requirements: 1.10, 2.2_

  - [ ] 2.2 Create one SQLAlchemy 2 model file per table under `backend/app/models/`
    - users, students, faculty, courses, enrollments, attendance, marks, timetable_slots, announcements, hostel_rooms, hostel_beds, hostel_applications, hostel_allocations, complaints, ai_chat_logs, exported from `models/__init__.py`
    - Unique `user_id` on students and faculty; unique (`student_id`, `course_id`) on enrollments; unique (`student_id`, `course_id`, `attendance_date`) on attendance
    - CHECK constraints for `users.role`, `attendance.status`, `hostel_applications.status`, `complaints.status`
    - Partial unique index on `hostel_allocations.bed_id` WHERE `active`
    - `users.password_hash` non-null, with no plaintext password column
    - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 1.7, 1.8, 1.9_

  - [ ] 2.3 Configure Alembic and create the initial migration
    - `alembic.ini` and `backend/alembic/env.py` read the database URL through `Settings_Loader` and import all models for metadata
    - Generate and review the initial revision in `backend/alembic/versions/` creating all tables, constraints and the partial unique index
    - _Requirements: 1.10, 1.11, 2.2, 2.6_

  - [ ]* 2.4 Write migration and constraint tests
    - `alembic upgrade head` on an empty test database creates all expected tables
    - Duplicate enrollment, duplicate attendance row, and a second active allocation on one bed each raise `IntegrityError`
    - _Requirements: 1.4, 1.5, 1.6, 1.11_

  - [ ]* 2.5 Write property test for allowed-value columns
    - **Property 1: Allowed-value columns accept only their enumerated set**
    - Hypothesis-generated strings inserted in a rolled-back transaction; insert succeeds if and only if the value is in the allowed set
    - **Validates: Requirements 1.7, 1.8**

- [ ] 3. Implement security primitives
  - [ ] 3.1 Implement `backend/app/core/security.py`
    - `hash_password` and `verify_password` using bcrypt
    - `create_access_token` (claims `sub`, `role`, `exp` from `jwt_expire_minutes`) and `decode_access_token`, signed with `jwt_secret`
    - _Requirements: 4.3, 4.4, 4.5_

  - [ ]* 3.2 Write property test for password hashing round trip
    - **Property 2: Password hashing round trip**
    - **Validates: Requirements 3.3, 4.3**

  - [ ]* 3.3 Write property test for token expiry
    - **Property 5: Token expiry follows configured minutes**
    - **Validates: Requirements 4.4**

  - [ ]* 3.4 Write property test for token signature binding
    - **Property 6: Token signature is secret-bound**
    - **Validates: Requirements 4.5**

- [ ] 4. Checkpoint - Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

- [ ] 5. Implement authentication, RBAC and API endpoints
  - [ ] 5.1 Create Pydantic schemas in `backend/app/schemas/`
    - `LoginRequest` (email, password), `TokenResponse` (access_token, token_type, role), `StudentProfile`, and minimal faculty and hostel placeholder responses
    - No schema exposes `password_hash`
    - _Requirements: 4.1, 4.6, 4.7, 5.6_

  - [ ] 5.2 Implement `backend/app/core/deps.py`
    - `get_current_user` (Bearer token; 401 for missing, malformed, bad signature, expired, or unknown user)
    - `require_role(*roles)` returning 403 on role mismatch
    - `get_current_student` deriving the student from `user.id` via `user_id`
    - _Requirements: 5.1, 5.2, 5.3, 5.4_

  - [ ] 5.3 Implement routers and wire `backend/app/main.py`
    - `POST /api/v1/auth/login` with the same generic 401 for unknown email and wrong password
    - `GET /api/v1/students/me` (`require_role("student")`, own profile only, no client-supplied id)
    - `GET /api/v1/faculty/me` (`require_role("faculty")`) and `GET /api/v1/hostel/me` (`require_role("hostel_admin")`) placeholders
    - Mount all routers under `/api/v1`; add CORS for the Vite dev origin; add global exception handlers that return generic 500 bodies without stack traces; ensure `password_hash` is never logged
    - _Requirements: 4.1, 4.2, 4.6, 4.7, 5.4, 5.5, 5.6, 5.7, 5.8_

  - [ ] 5.4 Create test fixtures in `backend/tests/conftest.py`
    - Test database session with per-test rollback, httpx `TestClient`, and fictional fixture users (two students, one faculty, one hostel_admin) with helper to obtain bearer tokens
    - _Requirements: 6.1, 6.6_

  - [ ] 5.5 Write required access-control tests in `backend/tests/test_auth_rbac.py`
    - No token on a protected endpoint returns 401
    - Student token on faculty and hostel_admin endpoints returns 403
    - Student A cannot read student B's records, including with B's id supplied in path, query or body
    - Valid login returns JWT and role; invalid login returns 401
    - `GET /api/v1/students/me` returns the caller's own profile; faculty and hostel placeholders reachable only by their roles
    - _Requirements: 5.6, 5.7, 6.1, 6.2, 6.3, 6.4, 6.5, 6.6_

  - [ ]* 5.6 Write property test for login token role
    - **Property 3: Login issues a token whose role matches the user**
    - **Validates: Requirements 4.1**

  - [ ]* 5.7 Write property test for uniform invalid-login rejection
    - **Property 4: Invalid login is rejected uniformly**
    - **Validates: Requirements 4.2**

  - [ ]* 5.8 Write property test for password hash non-disclosure
    - **Property 7: Password hash never appears in output**
    - **Validates: Requirements 4.6**

  - [ ]* 5.9 Write property test for malformed login payloads
    - **Property 8: Malformed login payloads fail validation without leaking internals**
    - **Validates: Requirements 4.7**

  - [ ]* 5.10 Write property test for missing or invalid tokens
    - **Property 9: Missing or invalid tokens are rejected**
    - **Validates: Requirements 5.2**

  - [ ]* 5.11 Write property test for role guard
    - **Property 10: Role guard rejects mismatched roles**
    - **Validates: Requirements 5.3**

  - [ ]* 5.12 Write property test for student data ownership
    - **Property 11: Student data ownership is JWT-derived and leak-proof**
    - **Validates: Requirements 5.4, 5.5**

- [ ] 6. Implement the seed script
  - [ ] 6.1 Implement `backend/seed.py`
    - Load settings through `Settings_Loader`; run in a single transaction
    - Create 1 system_admin, 2 faculty, 10 students, 1 hostel_admin, 4 courses, enrollments, sample attendance, marks, timetable slots, hostel rooms with beds, and announcements, all fictional
    - Hash all passwords with bcrypt; upsert users by email so reruns create no duplicates and exit 0
    - Print the Demo_Account emails and passwords for each role
    - _Requirements: 2.3, 3.1, 3.2, 3.3, 3.4, 3.5_

  - [ ]* 6.2 Write seed script tests
    - Running twice leaves row counts unchanged and does not error
    - One demo account exists per role, and every stored password is a bcrypt hash
    - _Requirements: 3.1, 3.2, 3.3, 3.4_

- [ ] 7. Checkpoint - Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

- [ ] 8. Implement the frontend authentication shell
  - [ ] 8.1 Scaffold the Vite React app with Tailwind CSS
    - Create `frontend/` with Vite (JavaScript), Tailwind config, React Router and Axios dependencies, and the `components/`, `pages/{auth,student,faculty,hostel}/`, `services/`, `context/` folders
    - Add a `VITE_API_BASE_URL` setting documented in a frontend env example
    - _Requirements: 8.4, 9.1_

  - [ ] 8.2 Implement `services/api.js` and `context/AuthContext.jsx`
    - Axios instance with request interceptor attaching `Authorization: Bearer <token>` and a response interceptor that clears the token and redirects to `/login` on 401
    - `AuthContext` exposes `{ user, role, token, login, logout }` and persists the token across reloads
    - _Requirements: 7.2, 7.3, 7.5, 7.6_

  - [ ] 8.3 Create shared components in `frontend/src/components/`
    - `Navbar` (shows role and logout control), `Sidebar`, `DashboardCard`, and `ProtectedRoute` (no token redirects to `/login`; disallowed role redirects to that role's own dashboard)
    - _Requirements: 7.8, 7.9, 8.2, 8.3, 8.4_

  - [ ] 8.4 Implement the Login page at `frontend/src/pages/auth/Login.jsx`
    - Form posting through `AuthContext.login`, showing the backend error message on failure and redirecting to the role's dashboard on success
    - _Requirements: 7.1, 7.4, 7.7_

  - [ ] 8.5 Create the dashboard shells
    - `pages/student/Dashboard.jsx`, `pages/faculty/Dashboard.jsx`, `pages/hostel/Dashboard.jsx` with Navbar, Sidebar and placeholder DashboardCards and no business logic
    - _Requirements: 8.1, 8.2, 8.5_

  - [ ] 8.6 Wire routing in `App.jsx` and `main.jsx`
    - Routes `/login`, `/student/*`, `/faculty/*`, `/hostel/*`, each portal wrapped in `ProtectedRoute` with the right allowed role; `system_admin` sees a "no portal available for this role" message
    - Wrap the app in `AuthContext` provider and the router
    - _Requirements: 7.4, 7.8, 7.9, 7.10_

  - [ ]* 8.7 Write Vitest tests for the auth shell
    - `AuthContext.login` stores token and role and surfaces backend errors
    - `API_Client` attaches the Authorization header
    - `ProtectedRoute` redirects correctly for no token and wrong role; `system_admin` sees the no-portal message
    - _Requirements: 7.3, 7.7, 7.8, 7.9, 7.10_

- [ ] 9. Documentation
  - [ ] 9.1 Write the root `README.md`
    - Windows PowerShell steps: create venv, install requirements, copy `.env.example` to `.env`, note that database `university_cms` must exist, run `alembic upgrade head`, run `python seed.py`, start uvicorn, install frontend dependencies and start Vite, run pytest
    - Table of Demo_Account emails and passwords per role
    - _Requirements: 3.6, 9.3, 9.4, 9.5, 9.6_

  - [ ] 9.2 Add the ER diagram to `docs/diagrams/er-diagram.md`
    - Mermaid ER diagram matching the schema in the design document
    - _Requirements: 9.1_

- [ ] 10. Final checkpoint - Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

## Notes

- Tasks marked with `*` are optional and can be skipped for a faster MVP.
- Tasks 5.4 and 5.5 are not optional because Requirement 6 mandates those tests.
- Each property test lives in its own file under `backend/tests/` and is tagged with its design property number.
- Each task references specific requirements for traceability.
- Checkpoints ensure incremental validation.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1"] },
    { "id": 1, "tasks": ["1.2"] },
    { "id": 2, "tasks": ["1.3", "2.1", "3.1"] },
    { "id": 3, "tasks": ["2.2", "3.2", "3.3", "3.4"] },
    { "id": 4, "tasks": ["2.3"] },
    { "id": 5, "tasks": ["2.4", "2.5"] },
    { "id": 6, "tasks": ["4"] },
    { "id": 7, "tasks": ["5.1", "5.2"] },
    { "id": 8, "tasks": ["5.3"] },
    { "id": 9, "tasks": ["5.4"] },
    { "id": 10, "tasks": ["5.5", "5.6", "5.7", "5.8", "5.9", "5.10", "5.11", "5.12"] },
    { "id": 11, "tasks": ["6.1"] },
    { "id": 12, "tasks": ["6.2"] },
    { "id": 13, "tasks": ["7"] },
    { "id": 14, "tasks": ["8.1"] },
    { "id": 15, "tasks": ["8.2", "8.3"] },
    { "id": 16, "tasks": ["8.4", "8.5"] },
    { "id": 17, "tasks": ["8.6"] },
    { "id": 18, "tasks": ["8.7", "9.1", "9.2"] },
    { "id": 19, "tasks": ["10"] }
  ]
}
```
