# Requirements: Database Foundation and Authentication (Spec 1)

## Introduction
Creates the shared PostgreSQL schema, seed data, and the login/RBAC system that every portal depends on. No portal features are built in this spec.

## Requirement 1: Shared database schema
**User Story:** As a developer, I want one relational schema for all portals so that data stays consistent across Student, Faculty and Hostel portals.

#### Acceptance Criteria
1. THE System SHALL define tables: users, students, faculty, courses, enrollments, attendance, marks, timetable_slots, announcements, hostel_rooms, hostel_beds, hostel_applications, hostel_allocations, complaints, ai_chat_logs.
2. THE System SHALL link students and faculty to users through a unique `user_id` foreign key.
3. THE System SHALL enforce unique (student_id, course_id) in enrollments, unique (student_id, course_id, attendance_date) in attendance, and unique bed assignment per active allocation.
4. THE System SHALL create the schema through Alembic migrations.
5. THE System SHALL store `password_hash` only, never plaintext passwords.

## Requirement 2: Seed data
**User Story:** As a team member, I want fictional demo data so that every portal can be tested and demonstrated.

#### Acceptance Criteria
1. WHEN `seed.py` runs, THE System SHALL create one system_admin, 2 faculty, 10 students, 1 hostel_admin, 4 courses, enrollments, sample attendance, marks, hostel rooms with beds, and announcements.
2. THE System SHALL create one documented demo account per role.
3. IF seed.py runs twice, THEN THE System SHALL not create duplicates.
4. THE System SHALL use only fictional data.

## Requirement 3: Login and logout
**User Story:** As a user, I want to log in with my email and password so that I can open my own dashboard.

#### Acceptance Criteria
1. WHEN valid credentials are submitted to `POST /api/v1/auth/login`, THE System SHALL return a JWT access token and the user's role.
2. IF credentials are invalid, THEN THE System SHALL return 401 with a generic message that does not reveal whether the email exists.
3. THE System SHALL set token expiry (default 60 minutes) via configuration.
4. WHEN the user logs out, THE Frontend SHALL discard the token and redirect to the login page.

## Requirement 4: Role-based access control
**User Story:** As the system owner, I want each role limited to its own features so that private data is protected.

#### Acceptance Criteria
1. THE System SHALL provide `get_current_user` and `require_role(...)` dependencies for FastAPI routes.
2. WHEN a request has no valid token, THE System SHALL return 401.
3. WHEN an authenticated user calls an endpoint for a different role, THE System SHALL return 403.
4. WHEN a student requests student data, THE System SHALL identify the student from the token only.
5. THE System SHALL include automated tests proving a student cannot access faculty or hostel endpoints, and cannot read another student's records.

## Requirement 5: Role-based dashboards (frontend shell)
**User Story:** As a user, I want to land on the dashboard for my role after login.

#### Acceptance Criteria
1. WHEN login succeeds, THE Frontend SHALL redirect student, faculty and hostel_admin users to their respective dashboard routes.
2. THE Frontend SHALL provide a `ProtectedRoute` that blocks pages not allowed for the current role.
3. THE Frontend SHALL show a basic layout (navbar, sidebar, placeholder cards) for each of the three portals.
4. WHERE the role is system_admin, THE System SHALL not provide a portal UI.

## Requirement 6: Project setup and configuration
#### Acceptance Criteria
1. THE Repository SHALL contain `.env.example` documenting DATABASE_URL, JWT_SECRET, JWT_EXPIRE_MINUTES and GEMINI_API_KEY.
2. THE Repository SHALL exclude `.env` through `.gitignore`.
3. THE README SHALL explain how to create the database, run migrations, run the seed script, and start both servers.
