# Security Audit

Scope: every route registered by the FastAPI app in `backend/app` (45 routes, excluding FastAPI's built-in `/docs`, `/redoc`, `/openapi.json`).

The table below is generated, not hand-written. Regenerate it from `backend` inside `backend/venv`:

```
python -m tests.route_inventory --markdown
```

The generator walks `app.routes` and reads each route's dependency tree. A role guard is recognised by the `allowed_roles` tag that `require_role` sets on its closure. A route is "course scoped" when `get_assigned_course` is in its dependency tree. `tests/test_route_guard_inventory.py` fails when a route has no role guard and is not in the public allowlist.

## Route inventory

Public routes (allowlist): `GET /health` and `POST /api/v1/auth/login`. All other routes need a valid JWT and a matching role.

| Method | Path | Guard | Allowed roles | Course scoped |
|---|---|---|---|---|
| POST | `/api/v1/ai/ask` | require_role | faculty, hostel_admin, student | no |
| POST | `/api/v1/auth/login` | public (allowlisted) | - | no |
| GET | `/api/v1/courses/{course_id}/announcements` | require_role | faculty | yes |
| POST | `/api/v1/courses/{course_id}/announcements` | require_role | faculty | yes |
| GET | `/api/v1/courses/{course_id}/attendance` | require_role | faculty | yes |
| POST | `/api/v1/courses/{course_id}/attendance` | require_role | faculty | yes |
| GET | `/api/v1/courses/{course_id}/attendance/dates` | require_role | faculty | yes |
| GET | `/api/v1/courses/{course_id}/attendance/summary` | require_role | faculty | yes |
| GET | `/api/v1/courses/{course_id}/marks` | require_role | faculty | yes |
| POST | `/api/v1/courses/{course_id}/marks` | require_role | faculty | yes |
| PATCH | `/api/v1/courses/{course_id}/marks/publish` | require_role | faculty | yes |
| GET | `/api/v1/courses/{course_id}/performance` | require_role | faculty | yes |
| GET | `/api/v1/courses/{course_id}/students` | require_role | faculty | yes |
| GET | `/api/v1/faculty/me` | require_role | faculty | no |
| GET | `/api/v1/faculty/me/courses` | require_role | faculty | no |
| GET | `/api/v1/faculty/me/dashboard` | require_role | faculty | no |
| GET | `/api/v1/faculty/me/timetable` | require_role | faculty | no |
| GET | `/api/v1/hostel/allocations` | require_role | hostel_admin | no |
| POST | `/api/v1/hostel/allocations` | require_role | hostel_admin | no |
| PATCH | `/api/v1/hostel/allocations/{allocation_id}` | require_role | hostel_admin | no |
| GET | `/api/v1/hostel/announcements` | require_role | hostel_admin | no |
| POST | `/api/v1/hostel/announcements` | require_role | hostel_admin | no |
| GET | `/api/v1/hostel/applications` | require_role | hostel_admin | no |
| GET | `/api/v1/hostel/applications/{application_id}` | require_role | hostel_admin | no |
| PATCH | `/api/v1/hostel/applications/{application_id}` | require_role | hostel_admin | no |
| PATCH | `/api/v1/hostel/beds/{bed_id}` | require_role | hostel_admin | no |
| GET | `/api/v1/hostel/complaints` | require_role | hostel_admin | no |
| PATCH | `/api/v1/hostel/complaints/{complaint_id}` | require_role | hostel_admin | no |
| GET | `/api/v1/hostel/dashboard` | require_role | hostel_admin | no |
| GET | `/api/v1/hostel/me` | require_role | hostel_admin | no |
| GET | `/api/v1/hostel/rooms` | require_role | hostel_admin | no |
| POST | `/api/v1/hostel/rooms` | require_role | hostel_admin | no |
| GET | `/api/v1/hostel/rooms/{room_id}` | require_role | hostel_admin | no |
| PATCH | `/api/v1/hostel/rooms/{room_id}` | require_role | hostel_admin | no |
| POST | `/api/v1/hostel/rooms/{room_id}/beds` | require_role | hostel_admin | no |
| GET | `/api/v1/students/me` | require_role | student | no |
| PATCH | `/api/v1/students/me` | require_role | student | no |
| GET | `/api/v1/students/me/announcements` | require_role | student | no |
| GET | `/api/v1/students/me/attendance` | require_role | student | no |
| GET | `/api/v1/students/me/complaints` | require_role | student | no |
| POST | `/api/v1/students/me/complaints` | require_role | student | no |
| GET | `/api/v1/students/me/courses` | require_role | student | no |
| GET | `/api/v1/students/me/dashboard` | require_role | student | no |
| GET | `/api/v1/students/me/hostel` | require_role | student | no |
| POST | `/api/v1/students/me/hostel/application` | require_role | student | no |
| GET | `/api/v1/students/me/results` | require_role | student | no |
| GET | `/api/v1/students/me/timetable` | require_role | student | no |
| GET | `/health` | public (allowlisted) | - | no |

## Authentication and authorization

- Missing, malformed, badly signed or expired tokens return 401.
- A valid token with a role that is not allowed on the route returns 403.
- On course-scoped routes, `get_assigned_course` returns 403 when the faculty user does not teach the course.
- `POST /api/v1/courses/{course_id}/announcements` is limited to the faculty assigned to the course. `/api/v1/ai/ask` is limited to student, faculty and hostel_admin.
- `tests/test_permission_matrix.py` checks 401, 403 and the course-ownership 403 for every route returned by the inventory.

## Identity source

- Student routes under `/api/v1/students/me` take the student from the JWT through `get_current_student`. Faculty routes under `/api/v1/faculty/me` use `get_current_faculty`. Hostel routes use the JWT user through `require_role("hostel_admin")`.
- No route under `/students/me` or `/faculty/me` has a path, query or body parameter named `user_id`, `student_id` or `faculty_id`. `test_route_guard_inventory.py` asserts this.
- Student write routes (hostel application, complaint) ignore `user_id`, `student_id` and `faculty_id` fields in the body. The permission matrix tests check that the created record belongs to the token's student.
- A student cannot read another student's attendance, results, hostel application or complaints through any request parameter. Tests cover two students with data.
- The only ID taken from a URL is the resource ID on faculty and hostel routes (`course_id`, `application_id`, and similar). Faculty course IDs pass through the ownership check above.

## Secrets

- Secrets (database URL, JWT secret, Gemini API key) are read from the project-root `.env` by `app/core/config.py`. `.env` is listed in `.gitignore`.
- `.env.example` documents the variables with placeholder values only.
- No secret or `password_hash` value is hard-coded in `backend/app`, `frontend/src` or `docs`. Passwords in `seed.py` are fictional demo credentials.
- Passwords are stored as bcrypt hashes. `password_hash` is never present in a response body (checked at any depth by the permission matrix tests) and is never logged.
- The Gemini key is used only by the backend. The AI module receives an authorized context built by the backend, never direct database access.
- A configuration error message lists only the names of missing or invalid settings, never their values.

## CORS

- Allowed origins come from `CORS_ORIGINS` (comma-separated). Entries are trimmed, trailing slashes are removed, and `*` entries are dropped.
- When no valid entry remains, the origins default to `http://localhost:5173` and `http://127.0.0.1:5173`.
- Allowed methods: `GET`, `POST`, `PATCH`, `OPTIONS`. Allowed headers: `Authorization`, `Content-Type`. These are the only ones the frontend uses.
- A request from an unlisted origin gets no `Access-Control-Allow-Origin` header. `tests/test_cors.py` covers this and a preflight with `DELETE`.

## Error handling

- Request validation errors return 422 with a list of `loc`, `msg` and `type`. The submitted input is not echoed, so passwords are not reflected.
- Unhandled exceptions return 500 with `{"detail": "Internal server error"}` and no stack trace. The log line contains only the HTTP method, path and exception type, never request bodies or user rows.
- Status codes: 401 unauthenticated, 403 wrong role or not your resource, 404 not found, 422 validation.
- `tests/test_unhandled_error.py` and `tests/test_input_validation.py` cover these behaviours.

## Fixes made during this audit

| Area | Before | After |
|---|---|---|
| CORS | `allow_methods=["*"]`, `allow_headers=["*"]`, and `get_cors_origins()` accepted a `*` entry from the environment | Wildcard origins are dropped, with a fallback to the two Vite dev origins. Methods are limited to `GET`, `POST`, `PATCH`, `OPTIONS` and headers to `Authorization`, `Content-Type` |
| Guard detection | `require_role` built an untagged closure, so guards could not be identified by inspecting routes | Each closure carries `allowed_roles` and `is_role_guard`. Behaviour is unchanged. The route inventory and the guard-coverage test use the tags, so a new unguarded route fails the test suite |
| Audit process | No automated check that every route is guarded | `tests/route_inventory.py` generates the table above. `tests/test_route_guard_inventory.py` fails on any unguarded, non-allowlisted route |

The inventory found no unguarded route, so no router needed a new guard.
