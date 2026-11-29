# Design Document

## Overview

Spec 1 (`spec/db-auth`) builds the foundation every later spec depends on: the shared PostgreSQL schema, Alembic migrations, fictional seed data, JWT-based login, role-based access control (RBAC), and the frontend authentication shell (login page, `AuthContext`, `ProtectedRoute`, and empty dashboard shells for the student, faculty and hostel_admin portals).

No portal business features (courses, attendance, marks, hostel workflows) are implemented in this spec. Their tables are created now so the schema is stable, but their endpoints and UI pages are out of scope here.

Design goals:
- One schema, defined through SQLAlchemy 2 models and created exclusively via Alembic migrations.
- A single source of truth for configuration (`Settings_Loader`) shared by the backend app, Alembic `env.py`, and the seed script, all reading the root `.env`.
- Authorization enforced only in the backend (`get_current_user`, `require_role`), never assumed from frontend routing.
- A seed script that is idempotent (safe to re-run) and produces one demo account per role.
- A minimal but real frontend shell proving the auth flow end-to-end, with no portal features yet.

## Architecture

```mermaid
graph TB
    subgraph Frontend
        Login[Login Page]
        AuthCtx[AuthContext]
        ApiClient[API_Client - Axios + JWT interceptor]
        PR[ProtectedRoute]
        Dash[Dashboard Shells: student / faculty / hostel]
    end

    subgraph Backend
        AuthRouter[auth router: POST /api/v1/auth/login]
        StudentsRouter[students router: GET /api/v1/students/me]
        FacultyRouter[faculty router: placeholder]
        HostelRouter[hostel router: placeholder]
        Deps[core/deps.py: get_current_user, require_role]
        Security[core/security.py: bcrypt, JWT encode/decode]
        Config[core/config.py: Settings_Loader]
        Models[app/models/*.py: SQLAlchemy 2 models]
        DB[(database.py: SQLAlchemy engine/session)]
    end

    subgraph Migrations_and_Seed
        Alembic[alembic/ env.py + versions]
        Seed[seed.py]
    end

    subgraph Storage
        Postgres[(PostgreSQL: university_cms)]
        EnvFile[.env root file]
    end

    Login --> ApiClient --> AuthRouter
    AuthCtx --> ApiClient
    PR --> AuthCtx
    Dash --> PR

    AuthRouter --> Security
    AuthRouter --> DB
    StudentsRouter --> Deps --> Security
    FacultyRouter --> Deps
    HostelRouter --> Deps
    StudentsRouter --> DB
    DB --> Models --> Postgres

    Config --> EnvFile
    AuthRouter --> Config
    Alembic --> Config
    Seed --> Config
    Alembic --> Postgres
    Seed --> Postgres
```

### Key architectural decisions

1. **Config loading uses an absolute, project-root-anchored path.** `Settings_Loader` (Pydantic `BaseSettings`) resolves the `.env` path relative to the `backend/` package location (e.g. `Path(__file__).resolve().parents[3] / ".env"`) rather than the process current working directory. This satisfies Requirement 2.1 ("regardless of the current working directory") and lets Alembic and the seed script, which may be invoked from different working directories, share the exact same settings object.

2. **Alembic and the seed script import `Settings_Loader` directly** instead of re-reading environment variables, so there is exactly one place that parses `DATABASE_URL`, `JWT_SECRET`, `JWT_EXPIRE_MINUTES`, `GEMINI_API_KEY` (Requirement 2.2, 2.3).

3. **Role storage uses a Postgres `CHECK` constraint (or native `ENUM` type) on `users.role`**, not just an application-level Pydantic validator, so the restriction (Requirement 1.7) holds even for direct DB access. The same approach applies to `attendance.status`, `hostel_applications.status`, and `complaints.status` (Requirement 1.8).

4. **Student/faculty identity is derived from the JWT `sub` claim (the `users.id`), never from a path or body parameter.** `get_current_user` loads the `User` row, and a second dependency `get_current_student`/`get_current_faculty` loads the linked `Student`/`Faculty` row by `user_id`. Routers that are "student-scoped" use this dependency chain exclusively, which structurally prevents the client from supplying a different student id (Requirement 5.4, 5.5).

5. **RBAC is a dependency, not a decorator or middleware.** `require_role(*roles)` returns a FastAPI dependency callable that depends on `get_current_user`, checks `user.role in roles`, and raises `HTTPException(403)` otherwise. This is composable with other dependencies and is the idiomatic FastAPI pattern.

6. **The frontend never hides data based on role beyond navigation/UX.** `ProtectedRoute` only improves UX (redirect instead of a broken page); the real authorization boundary is the backend. This matches tech.md rule 1.

7. **Seed idempotency** is achieved by upserting on a natural fictional key (e.g. `users.email`) — the seed script checks for existing rows by email before inserting, and wraps the whole run in a transaction so partial runs cannot leave duplicate or half-created rows (Requirement 3.4).

## Components and Interfaces

### Backend

| Component | Path | Responsibility |
|---|---|---|
| `Settings_Loader` | `backend/app/core/config.py` | Pydantic `BaseSettings` subclass; loads `DATABASE_URL`, `JWT_SECRET`, `JWT_EXPIRE_MINUTES` (default 60), `GEMINI_API_KEY` from the root `.env`; raises a startup error naming any missing required setting. |
| `database.py` | `backend/app/database.py` | SQLAlchemy 2 engine + `SessionLocal` + `get_db` dependency, built from `Settings_Loader.DATABASE_URL`. |
| Models | `backend/app/models/*.py` | One SQLAlchemy 2 declarative model per table (see Data Models). |
| `security.py` | `backend/app/core/security.py` | `hash_password`, `verify_password` (bcrypt via `passlib` or `bcrypt` package); `create_access_token`, `decode_access_token` (JWT via `python-jose` or `PyJWT`). |
| `deps.py` | `backend/app/core/deps.py` | `get_current_user(token, db) -> User`; `require_role(*roles) -> Callable`; `get_current_student(user, db) -> Student`. |
| `auth` router | `backend/app/routers/auth.py` | `POST /api/v1/auth/login` — verifies credentials, returns `{access_token, token_type, role}`. |
| `students` router | `backend/app/routers/students.py` | `GET /api/v1/students/me` guarded by `require_role("student")`, returns the caller's own `Student` profile. |
| `faculty` router | `backend/app/routers/faculty.py` | `GET /api/v1/faculty/me` placeholder guarded by `require_role("faculty")`. |
| `hostel` router | `backend/app/routers/hostel.py` | `GET /api/v1/hostel/me` placeholder guarded by `require_role("hostel_admin")`. |
| `main.py` | `backend/app/main.py` | FastAPI app factory; mounts routers under `/api/v1`; global exception handlers that never leak stack traces. |
| Alembic | `backend/alembic/env.py` + `versions/` | Migration environment configured to import `Settings_Loader` for the DB URL; one initial migration creating all Schema tables. |
| Seed script | `backend/seed.py` | Idempotent script creating fictional demo data for all roles and portal reference data. |

**Login contract**

```
POST /api/v1/auth/login
Request:  { "email": string, "password": string }
Response 200: { "access_token": string, "token_type": "bearer", "role": Role }
Response 401: { "detail": "Incorrect email or password" }   # generic, same for both failure cases
Response 422: { "detail": [...] }                             # Pydantic validation error, no stack trace
```

**`require_role` contract**

```python
def require_role(*allowed_roles: str) -> Callable[..., User]:
    def dependency(user: User = Depends(get_current_user)) -> User:
        if user.role not in allowed_roles:
            raise HTTPException(status_code=403, detail="Not authorized for this resource")
        return user
    return dependency
```

**`get_current_user` contract**

- Reads the `Authorization: Bearer <token>` header.
- Missing header, malformed token, invalid signature, or expired token → `HTTPException(401)`.
- Valid token but no matching `User` row → `HTTPException(401)`.
- Otherwise returns the `User` ORM object (never serializes `password_hash`).

### Frontend

| Component | Path | Responsibility |
|---|---|---|
| `api.js` | `frontend/src/services/api.js` | Axios instance; request interceptor attaches `Authorization: Bearer <token>` from `AuthContext`/storage; response interceptor on `401` clears the token and redirects to `/login`. |
| `AuthContext.jsx` | `frontend/src/context/AuthContext.jsx` | React context exposing `{ user, role, token, login(email, password), logout() }`; persists token (e.g. `localStorage`) across reloads. |
| `Login` page | `frontend/src/pages/auth/Login.jsx` | Form posting to `/api/v1/auth/login` via `AuthContext.login`; shows the backend's error message on failure; redirects to the role's dashboard on success. |
| `ProtectedRoute` | `frontend/src/components/ProtectedRoute.jsx` | Wraps a route element; no token → redirect to `/login`; token present but role not allowed → redirect to that role's own dashboard. |
| Dashboard shells | `frontend/src/pages/student/Dashboard.jsx`, `frontend/src/pages/faculty/Dashboard.jsx`, `frontend/src/pages/hostel/Dashboard.jsx` | `Navbar` + `Sidebar` + placeholder `DashboardCard`s, no business logic. |
| `Navbar`, `Sidebar`, `DashboardCard` | `frontend/src/components/` | Shared presentational components; `Navbar` shows role + logout control. |
| `App.jsx` | `frontend/src/App.jsx` | React Router route table: `/login`, `/student/*`, `/faculty/*`, `/hostel/*`, each portal subtree wrapped in `ProtectedRoute`; `system_admin` role renders a "no portal available" message instead of a route tree. |

## Data Models

All tables use snake_case plural names per structure.md. Primary keys are surrogate integer (or UUID) ids named `id` unless noted. Foreign keys follow `<entity>_id`.

```mermaid
erDiagram
    USERS ||--o| STUDENTS : "user_id"
    USERS ||--o| FACULTY : "user_id"
    STUDENTS ||--o{ ENROLLMENTS : enrolls
    COURSES ||--o{ ENROLLMENTS : contains
    FACULTY ||--o{ COURSES : teaches
    STUDENTS ||--o{ ATTENDANCE : has
    COURSES ||--o{ ATTENDANCE : scopes
    STUDENTS ||--o{ MARKS : has
    COURSES ||--o{ MARKS : scopes
    COURSES ||--o{ TIMETABLE_SLOTS : scheduled_in
    COURSES ||--o{ ANNOUNCEMENTS : scopes
    HOSTEL_ROOMS ||--o{ HOSTEL_BEDS : contains
    STUDENTS ||--o{ HOSTEL_APPLICATIONS : submits
    HOSTEL_APPLICATIONS ||--o| HOSTEL_ALLOCATIONS : resolves_to
    HOSTEL_BEDS ||--o{ HOSTEL_ALLOCATIONS : allocated_as
    STUDENTS ||--o{ COMPLAINTS : files
    USERS ||--o{ AI_CHAT_LOGS : asks

    USERS {
        int id PK
        string email
        string password_hash
        string role
        string full_name
        datetime created_at
    }
    STUDENTS {
        int id PK
        int user_id FK
        string roll_number
        string program
    }
    FACULTY {
        int id PK
        int user_id FK
        string department
    }
    COURSES {
        int id PK
        string code
        string title
        int faculty_id FK
    }
    ENROLLMENTS {
        int id PK
        int student_id FK
        int course_id FK
    }
    ATTENDANCE {
        int id PK
        int student_id FK
        int course_id FK
        date attendance_date
        string status
    }
    MARKS {
        int id PK
        int student_id FK
        int course_id FK
        string assessment_type
        numeric score
        numeric max_score
    }
    TIMETABLE_SLOTS {
        int id PK
        int course_id FK
        string day_of_week
        time start_time
        time end_time
    }
    ANNOUNCEMENTS {
        int id PK
        int course_id FK
        int posted_by_user_id FK
        string title
        string body
        datetime created_at
    }
    HOSTEL_ROOMS {
        int id PK
        string room_number
        int capacity
    }
    HOSTEL_BEDS {
        int id PK
        int room_id FK
        string bed_label
    }
    HOSTEL_APPLICATIONS {
        int id PK
        int student_id FK
        string status
        datetime submitted_at
    }
    HOSTEL_ALLOCATIONS {
        int id PK
        int application_id FK
        int bed_id FK
        bool active
        datetime allocated_at
    }
    COMPLAINTS {
        int id PK
        int student_id FK
        string status
        string description
    }
    AI_CHAT_LOGS {
        int id PK
        int user_id FK
        string question
        string answer
        datetime created_at
    }
```

### Constraints summary (maps to Requirement 1)

| Table | Constraint | Requirement |
|---|---|---|
| `users` | `role` restricted to `student`, `faculty`, `hostel_admin`, `system_admin` (CHECK or native enum) | 1.7 |
| `users` | `password_hash` not null; no plaintext password column exists | 1.9 |
| `students` | unique `user_id` | 1.3 |
| `faculty` | unique `user_id` | 1.3 |
| `enrollments` | unique (`student_id`, `course_id`) | 1.4 |
| `attendance` | unique (`student_id`, `course_id`, `attendance_date`); `status` restricted to `present`, `absent`, `leave` | 1.5, 1.8 |
| `hostel_applications` | `status` restricted to `pending`, `approved`, `rejected` | 1.8 |
| `complaints` | `status` restricted to `open`, `in_progress`, `resolved` | 1.8 |
| `hostel_allocations` | at most one row with `active = true` per `bed_id` (partial unique index on `bed_id` WHERE `active`) | 1.6 |

All tables are created and altered only through Alembic revisions under `backend/alembic/versions/` (Requirement 1.10, 1.11); no `Base.metadata.create_all()` call exists in application startup code.

### Settings schema

```python
class Settings(BaseSettings):
    database_url: str
    jwt_secret: str
    jwt_expire_minutes: int = 60
    gemini_api_key: str

    model_config = SettingsConfigDict(env_file=ROOT_ENV_PATH, extra="ignore")
```

If any required field (`database_url`, `jwt_secret`, `gemini_api_key`) is absent, Pydantic's `ValidationError` is caught at startup and re-raised as a clear, single-line error naming the missing setting (Requirement 2.7).

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system-essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

Most of this spec is schema definition, DB constraints, infrastructure wiring, and UI shell work, which the project's testing guidance says to validate with migrations/integration/example tests rather than property-based testing (PBT). However, the authentication and RBAC logic — password hashing, JWT creation/verification, role guarding, and student-data ownership enforcement — are pure-ish functions with a wide input space where PBT adds real value. The properties below cover that logic; everything else in this spec is covered under Testing Strategy as unit/integration/example tests.

A property reflection pass was applied to the prework: the role-restriction (1.7) and status-restriction (1.8) checks were merged into one parametrized property; the bcrypt hashing checks from Requirements 3.3 and 4.3 were merged into one round-trip property; and the student-ownership checks from Requirements 5.4 and 5.5 were merged into one property, since they exercise the same underlying mechanism (deriving identity from the JWT and rejecting any other student's data).

### Property 1: Allowed-value columns accept only their enumerated set

For any string value and any constrained column (`users.role`, `attendance.status`, `hostel_applications.status`, `complaints.status`), inserting a row with that value SHALL succeed if and only if the value is a member of that column's allowed set (`users.role`: `student`, `faculty`, `hostel_admin`, `system_admin`; `attendance.status`: `present`, `absent`, `leave`; `hostel_applications.status`: `pending`, `approved`, `rejected`; `complaints.status`: `open`, `in_progress`, `resolved`).

**Validates: Requirements 1.7, 1.8**

### Property 2: Password hashing round trip

For any non-empty password string, hashing it with `hash_password` and then calling `verify_password(password, hash)` SHALL return true, and calling `verify_password(other_password, hash)` with any different string SHALL return false. The stored hash SHALL never equal the plaintext password.

**Validates: Requirements 3.3, 4.3**

### Property 3: Login issues a token whose role matches the user

For any seeded user and their correct plaintext password, `POST /api/v1/auth/login` SHALL return status 200 with an access token that, when decoded, identifies a role equal to that user's actual `users.role`.

**Validates: Requirements 4.1**

### Property 4: Invalid login is rejected uniformly

For any credential pair where the email does not exist, or the email exists but the password is wrong, `POST /api/v1/auth/login` SHALL return status 401 with the same generic error message in both cases, and the response body SHALL contain no indication of whether the email exists in the system.

**Validates: Requirements 4.2**

### Property 5: Token expiry follows configured minutes

For any configured `JWT_EXPIRE_MINUTES` value (including the unset/default case of 60), a token created at a given issue time SHALL carry an `exp` claim equal to the issue time plus that many minutes.

**Validates: Requirements 4.4**

### Property 6: Token signature is secret-bound

For any token created with a given `JWT_SECRET`, decoding that token with the same secret SHALL succeed and return the original claims, and decoding it with any different secret SHALL fail with an invalid-signature error.

**Validates: Requirements 4.5**

### Property 7: Password hash never appears in output

For any `User` record with an arbitrary `password_hash`, serializing that user into an API response body or writing a log line about that user SHALL never contain the `password_hash` value.

**Validates: Requirements 4.6**

### Property 8: Malformed login payloads fail validation without leaking internals

For any login request body missing the `email` field, missing the `password` field, missing both, or with either field at the wrong type, `POST /api/v1/auth/login` SHALL return status 422 with a validation error body that contains no stack trace or internal file path.

**Validates: Requirements 4.7**

### Property 9: Missing or invalid tokens are rejected

For any request to a protected endpoint carrying no `Authorization` header, a malformed token, a token signed with a different secret, or a token whose `exp` has passed, `get_current_user` SHALL raise a 401 error and SHALL NOT return a `User`.

**Validates: Requirements 5.2**

### Property 10: Role guard rejects mismatched roles

For any authenticated user and any `require_role(...)` guard whose allowed-role set does not contain that user's role, calling the guarded endpoint SHALL return status 403.

**Validates: Requirements 5.3**

### Property 11: Student data ownership is JWT-derived and leak-proof

For any two distinct seeded students A and B, when A's valid token is used to call a student-scoped endpoint — regardless of any client-supplied student identifier in the path, query, or body — the endpoint SHALL return only A's own data, SHALL NOT return any of B's data, and any attempt to address B's record directly (for example `/students/me` with B's id supplied by the client) SHALL return status 403 or 404 with no data from B's record in the body.

**Validates: Requirements 5.4, 5.5**

## Error Handling

| Scenario | Backend behavior | Status | Requirement |
|---|---|---|---|
| Login with non-existent email | Generic "Incorrect email or password" message, no indication email is unknown | 401 | 4.2 |
| Login with wrong password | Same generic message as above | 401 | 4.2 |
| Login request missing email/password or wrong types | Pydantic validation error, no stack trace | 422 | 4.7 |
| Request to protected endpoint with no/invalid/expired token | Generic "Not authenticated" detail | 401 | 5.2 |
| Authenticated request to an endpoint restricted to another role | Generic "Not authorized for this resource" detail | 403 | 5.3 |
| Student requests another student's record | 403 (preferred) or 404, no data from that record in the body | 403/404 | 5.5 |
| Required `.env` setting missing at startup | Process fails to start; error message names the missing setting (e.g. `"Missing required setting: JWT_SECRET"`) | n/a (startup failure) | 2.7 |
| Unhandled server exception | FastAPI exception handler returns a generic 500 body with no stack trace or internal paths; full details go to server-side logs only | 500 | tech.md rule 9 |
| Seed script run against an already-seeded database | Script detects existing rows by natural key (e.g. email) and skips re-insertion; exits 0 | n/a | 3.4 |
| Duplicate `(student_id, course_id)`, `(student_id, course_id, attendance_date)`, or a second active allocation on the same bed | Database raises `IntegrityError`; service layer catches it and returns 409 or 422 with a clear message | 409/422 | 1.4, 1.5, 1.6 |
| Frontend receives 401 on any API call | `API_Client` response interceptor clears the stored token and the app redirects to `/login` | n/a | 7.6 |
| Frontend route not permitted for the current role | `ProtectedRoute` redirects to that role's own dashboard | n/a | 7.9 |
| `system_admin` opens the frontend | No portal route tree rendered; a "no portal available for this role" message is shown instead | n/a | 7.10 |

## Testing Strategy

**Property-based tests** (backend, Python, using the `hypothesis` library, minimum 100 iterations per test, each tagged with a comment referencing its design property):

- Implement Properties 1–11 above as Hypothesis-driven pytest tests in `backend/tests/`.
- Property 1 (allowed-value columns) and Property 11 (ownership) run against a transactional test database (rolled back per test case) so repeated iterations do not accumulate state.
- Property 3, 4, 9, 10, 11 use the httpx `TestClient` against the real FastAPI app with seeded/fixture users; Hypothesis generates the varying inputs (bad tokens, bogus ids, credential pairs, payload shapes) while the seeded users stay fixed.
- Tag format example:
  ```python
  # Feature: db-auth, Property 2: For any non-empty password string, hash_password/verify_password round-trips correctly and never equals the plaintext
  @given(password=st.text(min_size=1))
  @settings(max_examples=100)
  def test_password_hash_round_trip(password):
      ...
  ```

**Unit and integration tests** (backend, pytest + httpx `TestClient`, example-based):

- Alembic migration smoke test: `alembic upgrade head` against an empty test database creates all expected tables without error (Requirement 1.11).
- Schema constraint examples: duplicate `(student_id, course_id)` in `enrollments`, duplicate `(student_id, course_id, attendance_date)` in `attendance`, and a second active `hostel_allocations` row for the same bed each raise an `IntegrityError` (Requirements 1.4, 1.5, 1.6).
- `Settings_Loader` loads successfully from the root `.env` regardless of current working directory; removing one required variable raises a startup error naming it, parametrized over `DATABASE_URL`, `JWT_SECRET`, `GEMINI_API_KEY` (Requirements 2.1–2.3, 2.7).
- Seed script: running it twice against the same database leaves row counts unchanged and exits without error; one demo account per role exists afterward with a bcrypt-hashed password (Requirements 3.1, 3.2, 3.4, 3.5).
- `GET /api/v1/students/me` returns exactly the caller's own profile fields for a seeded student (Requirement 5.6).
- Placeholder endpoints for `faculty` and `hostel_admin` exist and are reachable only by their respective roles (Requirement 5.7).
- Required Test_Suite coverage per Requirement 6: no-token request to a protected endpoint returns 401 (6.2); a student token on a faculty endpoint and on a hostel_admin endpoint returns 403 (6.3); one student cannot read another's records even when the other's id is client-supplied (6.4); valid login returns a JWT and role while invalid login returns 401 (6.5). All fixtures use fictional data (6.6).

**Frontend tests** (Vitest, optional per tech.md, example/snapshot-based — not PBT, since this is UI rendering and navigation):

- `AuthContext.login` stores the token and role on success and surfaces the backend's error message on failure (Requirement 7.7).
- `API_Client` interceptor attaches the `Authorization` header when a token is present.
- `ProtectedRoute` redirects to `/login` with no token, and to the user's own dashboard when the role doesn't match the route (Requirements 7.8, 7.9).
- Dashboard shells render `Navbar`, `Sidebar`, and placeholder `DashboardCard`s with no business logic (Requirement 8.2, 8.5).
- `system_admin` sees the "no portal available" message instead of a dashboard (Requirement 7.10).

**Documentation/setup checks** (manual verification, not automated tests):

- README PowerShell steps are followed once on a clean clone to confirm the venv, dependency install, `.env` copy, migrations, seed script, and dev servers all work as documented (Requirement 9.3, 9.4, 9.5, 9.6).
