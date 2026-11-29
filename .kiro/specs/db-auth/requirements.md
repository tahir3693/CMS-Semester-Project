# Requirements Document

## Introduction

This spec (Spec 1, branch `spec/db-auth`) creates the shared PostgreSQL schema, seed data, and the login and role-based access control (RBAC) system that every portal of the University Campus Management System depends on. It also delivers the frontend shell (login, auth context, protected routes, empty dashboards) for the student, faculty and hostel_admin portals. No portal business features are built in this spec. All demo data is fictional.

## Glossary

- **System**: The University CMS as a whole (backend, database and frontend).
- **Backend**: The FastAPI application in `backend/`.
- **Frontend**: The React + Vite + Tailwind application in `frontend/`.
- **Database**: The PostgreSQL database `university_cms`, shared by all portals.
- **Schema**: The set of tables defined by SQLAlchemy 2 models and created by Alembic migrations.
- **Seed_Script**: The script `backend/seed.py` that inserts fictional demo data.
- **Auth_Service**: The Backend component that handles `POST /api/v1/auth/login`, JWT creation and password verification.
- **Access_Guard**: The Backend dependencies `get_current_user` and `require_role(...)` in `backend/app/core/deps.py`.
- **Settings_Loader**: The Backend configuration module `backend/app/core/config.py`.
- **Root_Env_File**: The file `University-CMS/.env` in the project root.
- **Env_Example_File**: The file `University-CMS/.env.example` in the project root.
- **Role**: One of `student`, `faculty`, `hostel_admin`, `system_admin`.
- **Demo_Account**: A seeded fictional user account, one per Role, documented in the README.
- **AuthContext**: The React context in `frontend/src/context/AuthContext.jsx` that holds the token and user role.
- **API_Client**: The Axios instance in `frontend/src/services/api.js` with a JWT interceptor.
- **ProtectedRoute**: The React component that blocks pages not allowed for the current Role.
- **Dashboard_Shell**: A basic layout with navbar, sidebar and placeholder cards for one portal.
- **Test_Suite**: The pytest and httpx TestClient tests in `backend/tests/`.
- **README**: The file `README.md` in the project root.

## Requirements

### Requirement 1: Shared database schema

**User Story:** As a developer, I want one relational schema for all portals, so that data stays consistent across the Student, Faculty and Hostel portals.

#### Acceptance Criteria

1. THE Schema SHALL define the tables users, students, faculty, courses, enrollments, attendance, marks, timetable_slots, announcements, hostel_rooms, hostel_beds, hostel_applications, hostel_allocations, complaints and ai_chat_logs, using snake_case plural names.
2. THE Backend SHALL define each Schema table as a SQLAlchemy 2 model in its own file under `backend/app/models/`.
3. THE Schema SHALL link students and faculty to users through a unique `user_id` foreign key in each of the students and faculty tables.
4. THE Schema SHALL enforce a unique constraint on (student_id, course_id) in enrollments.
5. THE Schema SHALL enforce a unique constraint on (student_id, course_id, attendance_date) in attendance.
6. THE Schema SHALL enforce at most one active hostel allocation per bed in hostel_allocations.
7. THE Schema SHALL restrict users.role to `student`, `faculty`, `hostel_admin` and `system_admin`.
8. THE Schema SHALL restrict attendance status to `present`, `absent` and `leave`, application status to `pending`, `approved` and `rejected`, and complaint status to `open`, `in_progress` and `resolved`.
9. THE Schema SHALL store `password_hash` in users and SHALL store no plaintext password column.
10. THE Backend SHALL create and change the Schema only through Alembic migrations.
11. WHEN `alembic upgrade head` runs against an empty Database, THE Backend SHALL create all Schema tables without error.

### Requirement 2: Root environment configuration

**User Story:** As a developer, I want a single `.env` file in the project root, so that the backend, migrations and seed script share one configuration.

#### Acceptance Criteria

1. THE Settings_Loader SHALL load configuration from the Root_Env_File, resolved from the project root regardless of the current working directory.
2. THE Alembic `env.py` SHALL load the Database URL from the Root_Env_File through the Settings_Loader.
3. THE Seed_Script SHALL load the Database URL from the Root_Env_File through the Settings_Loader.
4. THE Env_Example_File SHALL document DATABASE_URL, JWT_SECRET, JWT_EXPIRE_MINUTES and GEMINI_API_KEY with placeholder values only.
5. THE Repository SHALL list `.env` in `.gitignore`.
6. THE Database URL SHALL target the existing PostgreSQL database `university_cms`.
7. IF a required setting is missing from the Root_Env_File, THEN THE Settings_Loader SHALL stop startup with an error message that names the missing setting.

### Requirement 3: Seed data

**User Story:** As a team member, I want fictional demo data, so that every portal can be tested and demonstrated.

#### Acceptance Criteria

1. WHEN the Seed_Script runs, THE Seed_Script SHALL create one system_admin, 2 faculty, 10 students, 1 hostel_admin, 4 courses, enrollments, sample attendance records, marks, hostel rooms with beds, and announcements.
2. THE Seed_Script SHALL create one Demo_Account for each of the Roles system_admin, faculty, student and hostel_admin.
3. THE Seed_Script SHALL store each seeded password as a bcrypt hash.
4. WHEN the Seed_Script runs a second time against an already seeded Database, THE Seed_Script SHALL complete without error and without creating duplicate rows.
5. THE Seed_Script SHALL use only fictional names, emails and identifiers.
6. THE README SHALL list the email and password of each Demo_Account.

### Requirement 4: Login

**User Story:** As a user, I want to log in with my email and password, so that I can open my own dashboard.

#### Acceptance Criteria

1. WHEN valid credentials are submitted to `POST /api/v1/auth/login`, THE Auth_Service SHALL return a JWT access token and the user's Role.
2. IF the submitted credentials are invalid, THEN THE Auth_Service SHALL return status 401 with a generic message that does not reveal whether the email exists.
3. THE Auth_Service SHALL hash passwords with bcrypt and verify them against `password_hash`.
4. THE Auth_Service SHALL set the token expiry from JWT_EXPIRE_MINUTES, with a default of 60 minutes.
5. THE Auth_Service SHALL sign tokens with JWT_SECRET from the Root_Env_File.
6. THE Backend SHALL exclude `password_hash` from all API responses and log output.
7. IF the login request body is missing the email or password, THEN THE Backend SHALL return status 422 with a validation error that contains no stack trace.

### Requirement 5: Role-based access control

**User Story:** As the system owner, I want each Role limited to its own features, so that private data is protected.

#### Acceptance Criteria

1. THE Access_Guard SHALL provide `get_current_user` and `require_role(...)` as FastAPI dependencies.
2. IF a request to a protected endpoint has no token, an invalid token or an expired token, THEN THE Access_Guard SHALL return status 401.
3. IF an authenticated user calls an endpoint restricted to a different Role, THEN THE Access_Guard SHALL return status 403.
4. WHEN a student requests student-scoped data, THE Backend SHALL identify the student from the JWT only and SHALL ignore any client-supplied student identifier.
5. IF a student requests a record that belongs to another student, THEN THE Backend SHALL return status 403 or 404 and SHALL return no data from that record.
6. THE Backend SHALL expose `GET /api/v1/students/me` guarded by `require_role("student")`, returning only the authenticated student's profile.
7. THE Backend SHALL expose a protected placeholder endpoint for each of the faculty and hostel_admin Roles, guarded by `require_role("faculty")` and `require_role("hostel_admin")` respectively, so that Role guards are testable.
8. THE Backend SHALL serve all endpoints under the prefix `/api/v1`.

### Requirement 6: Automated backend tests

**User Story:** As a developer, I want automated access-control tests, so that security regressions are caught before merging.

#### Acceptance Criteria

1. THE Test_Suite SHALL use pytest with the httpx TestClient.
2. THE Test_Suite SHALL include a test showing that a request without a token to a protected endpoint returns status 401.
3. THE Test_Suite SHALL include a test showing that a student token on a faculty endpoint and on a hostel_admin endpoint returns status 403.
4. THE Test_Suite SHALL include a test showing that one student cannot read another student's records, including when the other student's identifier is supplied by the client.
5. THE Test_Suite SHALL include a test showing that valid login returns a JWT and the Role, and that invalid login returns status 401.
6. THE Test_Suite SHALL use seeded or fixture data that is fictional.

### Requirement 7: Frontend authentication and routing

**User Story:** As a user, I want to land on the dashboard for my Role after login, so that I see only my portal.

#### Acceptance Criteria

1. THE Frontend SHALL provide a Login page at `frontend/src/pages/auth/` that submits email and password to `POST /api/v1/auth/login`.
2. THE AuthContext SHALL store the token and Role and SHALL expose login and logout functions.
3. THE API_Client SHALL attach the stored token as a Bearer Authorization header to every request.
4. WHEN login succeeds, THE Frontend SHALL redirect student, faculty and hostel_admin users to the dashboard route of their own portal.
5. WHEN the user logs out, THE AuthContext SHALL discard the token and THE Frontend SHALL redirect to the Login page.
6. IF the Backend returns status 401 for an API request, THEN THE API_Client SHALL discard the token and THE Frontend SHALL redirect to the Login page.
7. IF the Backend rejects login, THEN THE Login page SHALL display the error message returned by the Backend.
8. IF a user without a valid token opens a protected route, THEN THE ProtectedRoute SHALL redirect to the Login page.
9. IF an authenticated user opens a route not allowed for the user's Role, THEN THE ProtectedRoute SHALL redirect to the dashboard of that user's own Role.
10. WHERE the Role is system_admin, THE Frontend SHALL provide no portal UI and SHALL show a message that no portal is available for this Role.

### Requirement 8: Dashboard shells

**User Story:** As a user, I want a basic portal layout, so that later specs can add features to a consistent frame.

#### Acceptance Criteria

1. THE Frontend SHALL provide a Dashboard_Shell for each of the student, faculty and hostel_admin portals, placed under `frontend/src/pages/student/`, `frontend/src/pages/faculty/` and `frontend/src/pages/hostel/`.
2. THE Dashboard_Shell SHALL contain a Navbar, a Sidebar and placeholder DashboardCard components from `frontend/src/components/`.
3. THE Navbar SHALL display the signed-in user's Role and a logout control.
4. THE Frontend SHALL style all components with Tailwind CSS.
5. THE Dashboard_Shell SHALL contain no portal business features.

### Requirement 9: Project setup and documentation

**User Story:** As a team member, I want clear Windows setup steps, so that I can run the project from a fresh clone.

#### Acceptance Criteria

1. THE Repository SHALL follow the directory layout defined in `structure.md`, including `backend/app/`, `backend/alembic/`, `backend/tests/`, `frontend/src/` and `docs/`.
2. THE Backend SHALL list its Python dependencies in `backend/requirements.txt`.
3. THE README SHALL explain, using Windows PowerShell commands, how to create the Python virtual environment, install backend dependencies, copy `.env.example` to `.env` in the project root, run Alembic migrations, run the Seed_Script, and start the Backend server.
4. THE README SHALL explain, using Windows PowerShell commands, how to install frontend dependencies and start the Vite development server.
5. THE README SHALL explain how to run the Test_Suite.
6. THE README SHALL state that the PostgreSQL database `university_cms` must exist before migrations run.
