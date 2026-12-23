# Design Document: final-polish

## Overview

This design turns the final review into concrete, repeatable checks. Instead of a one-time manual audit, the security review becomes an automated route-inventory test that fails when a new route has no guard. The seed gaps become a test that queries the seeded database. The UI states become two small shared components plus one error-message function. The docs (`security-audit.md`, `demo-accounts.md`, `demo-script.md`, README) are written by hand and checked by light content tests so they cannot drift from the code.

Findings from inspecting the code, which the design builds on:

- Every route in `backend/app/routers` already takes `require_role(...)`, `get_current_student`, `get_current_faculty` or `get_assigned_course` as a parameter dependency. No router uses `dependencies=[...]`. `require_role` builds a new closure on each call, so a guard cannot be recognised by function identity. This design tags the closure with its allowed roles.
- `main.py` registers `CORSMiddleware` with `allow_methods=["*"]` and `allow_headers=["*"]`. `get_cors_origins()` accepts a `*` entry from the environment. Both conflict with Requirement 4.
- The Frontend uses only `GET`, `POST` and `PATCH` (no `api.put` or `api.delete` call exists).
- `ResourceState` handles loading, 403 and a generic error. It does not handle network errors, 404/422 `detail`, or empty lists. `DataTable` already wraps tables in `overflow-x-auto`. `PortalShell` already collapses the sidebar below `md`.
- `seed.py` already contains students without a hostel application (indexes 5 to 9), vacant beds (`A-101 Bed-2`, `A-102 Bed-2`, `B-201`), unpublished `assignment` marks and an unpublished `final` mark. Attendance under 75 percent is likely but not guaranteed by construction, so it is asserted by a test and made explicit in the seed if the test fails.
- Backend tests use a per-test rolled-back PostgreSQL session (`db_session`, `client`, `users`, `auth_headers`, `fake_gemini`) and `hypothesis` is installed. The Frontend has Vitest only (no `fast-check`), so Frontend tests are example and table driven.

## Architecture

```mermaid
flowchart LR
  subgraph Backend
    deps[core/deps.py<br/>require_role tagged with allowed_roles]
    main[main.py<br/>CORS + handlers]
    routes[(app.routes)]
  end
  subgraph Tests[backend/tests]
    inv[test_route_guard_inventory.py]
    matrix[test_permission_matrix.py]
    cors[test_cors.py]
    seedgap[test_seed_demo_gaps.py]
    docs[test_docs_deliverables.py]
  end
  routes --> inv
  deps --> inv
  inv --> matrix
  main --> cors
  seed[seed.py] --> seedgap
  seed --> docs
  subgraph Frontend
    err[utils/errorMessage.js]
    rs[ResourceState.jsx]
    es[EmptyState.jsx]
    sb[SubmitButton.jsx]
  end
  err --> rs
  subgraph Docs
    sa[docs/security-audit.md]
    da[docs/demo-accounts.md]
    ds[docs/demo-script.md]
    rd[README.md]
  end
  inv -. generates rows for .-> sa
```

Decision: audit by walking `app.routes`, not by grepping source. FastAPI exposes `route.dependant.dependencies` recursively, so the test sees guards applied through `get_current_student`, `get_current_faculty` and `get_assigned_course` as well as direct `require_role`. A grep would miss indirect guards and would not notice a route added later.

## Components and Interfaces

### Backend

**`core/deps.py` (modified).** `require_role` sets two attributes on the returned `_guard` function: `_guard.allowed_roles = frozenset(roles)` and `_guard.is_role_guard = True`. Behaviour is unchanged. `get_current_student` and `get_current_faculty` already depend on `require_role("student")` and `require_role("faculty")`, so the walk finds the tag through them.

**`main.py` (modified).**
- `get_cors_origins()` drops any entry equal to `*` and keeps the existing fallback to `VITE_DEV_ORIGINS` when no valid entry remains.
- `CORSMiddleware` is configured with `allow_methods=["GET", "POST", "PATCH", "OPTIONS"]` and `allow_headers=["Authorization", "Content-Type"]`. `allow_credentials` stays `True`, which is valid because origins are explicit.
- The existing 422 and 500 handlers already satisfy Requirements 3.5 and the no-echo rule, so they stay unchanged.

**Route inventory helper (`tests/route_inventory.py`, new).**

```python
PUBLIC_ALLOWLIST = {("GET", "/health"), ("POST", "/api/v1/auth/login")}

@dataclass(frozen=True)
class RouteInfo:
    method: str
    path: str
    allowed_roles: frozenset[str] | None   # None = no role guard found
    param_names: frozenset[str]            # path, query and body field names

def iter_routes(app) -> list[RouteInfo]: ...
def find_role_guards(dependant) -> list[Callable]: ...  # recursive over dependant.dependencies
```

`iter_routes` yields one `RouteInfo` per `(method, path)` of every `APIRoute`, skipping FastAPI's built-in docs routes (`/docs`, `/redoc`, `/openapi.json`, `/docs/oauth2-redirect`). `find_role_guards` returns every callable with `is_role_guard`. The effective allowed roles are the intersection of all tagged guards on the route (a route that stacks two guards is as restrictive as both). A route with `allowed_roles is None` and not in `PUBLIC_ALLOWLIST` is an audit failure.

`get_assigned_course` adds a second authorization layer (ownership). It sits on routes whose tagged role is `faculty`, so the inventory marks such routes as `course_scoped` by detecting `get_assigned_course` in the dependant tree. The matrix test uses that flag to add the "faculty of another course gets 403" case.

**Audit report generation.** `python -m tests.route_inventory --markdown` prints the table rows (method, path, guard, allowed roles, course scoped). The output is pasted into `docs/security-audit.md` by hand once; `test_docs_deliverables.py` checks that every inventory route appears in the file, so the document cannot go stale silently.

**Seed (`seed.py`).** No structural change expected. The seed gets named constants for the demo gap rows so tests and docs refer to the same records:

```python
DEMO_APPLICANT_EMAIL = "student6@cms.example.test"   # no hostel application
DEMO_PENDING_EMAIL   = "student2@cms.example.test"   # pending application (already seeded)
DEMO_FACULTY_EMAIL   = "faculty1@cms.example.test"   # teaches CS101 (unpublished final mark)
```

If the gap test finds no student under 75 percent in any course, the seed assigns the pattern of student 10 in CS201 so at least one student falls under 75 percent (for example 6 present of 10).

**Demo script prerequisites.** Student 5 has an approved, unallocated application and could be used for the allocate step. The demo script uses the pending application of student 2 for approve, so approve and allocate target the same person: step 1 uses `student6` to apply, step 2 approves that new application, step 3 allocates `A-101 Bed-2` to it. Pre-seeded applications are not used in the flow, so the flow works on fresh seed data and the reset procedure restores it.

**Reset procedure.** Documented as: `alembic downgrade base`, `alembic upgrade head`, `python seed.py` (seed is idempotent, so a plain re-run restores seeded rows that were edited, but it does not remove rows created during the demo; the downgrade/upgrade removes them).

### Frontend

**`utils/errorMessage.js` (new).** Pure function:

```js
export function getErrorMessage(error) -> { kind, message }
// kind: 'network' | 'forbidden' | 'unauthorized' | 'client' | 'server' | 'unknown'
```

| Condition | kind | message |
|---|---|---|
| no `error.response` | network | "Cannot reach the server. Check your connection and try again." |
| 401 | unauthorized | "Your session has expired. Please sign in again." (rendered as `null` by `ResourceState`; the interceptor redirects) |
| 403 | forbidden | "You do not have permission to view this." |
| 404 or 422 with string `detail` | client | the `detail` text |
| 404 or 422 with non-string `detail` | client | "We could not process that request. Please check your input." |
| status >= 500 | server | "Something went wrong on our side. Please try again." |
| other | unknown | "Something went wrong. Please try again." |

**`ResourceState.jsx` (modified).** Calls `getErrorMessage`. Shows a Retry button for `network`, `server` and `unknown`. Existing props stay the same, so no page changes are needed for loading and error behaviour. New optional props: `empty` (boolean) and `emptyTitle`/`emptyHint`; when `empty` is true and there is no error, it renders `EmptyState` instead of `children`.

**`EmptyState.jsx` (new).** `{ itemName, hint }` renders "No {itemName} yet." plus the optional hint (for example "Ask your hostel admin to add rooms."). `DataTable` keeps its `emptyMessage` prop; pages pass messages that name the items.

**`SubmitButton.jsx` (new).** `{ pending, pendingLabel = 'Saving...', children, ...rest }` renders a `type="submit"` button that is `disabled` and shows `pendingLabel` while `pending` is true. Forms that do not already disable the button while submitting are switched to it during the page audit.

**Page audit.** A checklist test (`pages.shell.test.jsx`) renders the route tree from `App.jsx` with mocked `api` and asserts every portal child route renders inside `PortalShell` (navbar, sidebar, `main`). Each page is checked by reading it for: `useApiResource` result passed through `ResourceState`, tables inside `DataTable` or an `overflow-x-auto` wrapper, and forms using `SubmitButton`. Pages found out of line are fixed in place.

**Mobile.** `PortalShell` already provides the toggle (`aria-expanded`). Remaining fixes are CSS: `min-w-0` on flex children and `overflow-x-auto` on any raw `<table>` outside `DataTable`. Layout cannot be measured in jsdom, so the 375 px check is a manual item in the demo script's pre-flight list, plus component tests for the toggle.

### Documentation deliverables

| File | Content | Source of truth |
|---|---|---|
| `docs/security-audit.md` | Per-route table (method, path, guard, roles, course scoped), identity-source section, secrets section, CORS section, error-handling section, fixes made | Route inventory output and code review |
| `docs/demo-accounts.md` | Table of one account per role plus student range, fictional-data notice, "exists only after `python seed.py`" notice | `seed.DEMO_ACCOUNTS`, `STUDENT_PASSWORD` |
| `docs/demo-script.md` | Preconditions, 8 ordered steps (account, page, action, expected result), AI example question and expected answer shape, fallback message, reset procedure | Seed constants, `ai/assistant.py` fallback text |
| `README.md` | Rewritten per Requirement 9; removes the single-branch statement; links to the three docs and the ER diagram | `.env.example`, steering structure |

Student accounts in `demo-accounts.md` are listed as `student1`..`student10@cms.example.test` with one named example per the requirement (`student1`), and the AI demo uses a student whose attendance is under 75 percent as determined by the gap test (the test prints that student's email so the doc can name it).

## Data Models

No schema or Alembic change. The only data-shape additions are the Python-side `RouteInfo` dataclass above and the seed constants. Fixture data stays fictional (`cms.example.test` for the seed, `example.test` for test fixtures).

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system-essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

Redundancy review: criteria 1.4, 2.6 and 1.3 reduce to the same inventory and matrix checks, so they are merged into the first and third properties. Criteria 2.1, 2.2 and 2.3 are merged into the fourth. Criteria 4.1, 4.2 and 4.4 are merged into the sixth. Error-message mapping (6.7 to 6.11) is table driven on the Frontend, so it appears in the testing strategy instead of as a hypothesis property.

### Property 1: Every route is guarded or explicitly public

For any route in `app.routes` (excluding framework docs routes), the route has at least one role guard in its dependency tree, or its `(method, path)` is in the public allowlist `{GET /health, POST /api/v1/auth/login}`.

**Validates: Requirements 1.1, 1.4, 2.6**

### Property 2: Missing or invalid credentials yield 401

For any guarded route and any credential that is absent, malformed, badly signed or expired, the response status is 401.

**Validates: Requirements 1.2**

### Property 3: Disallowed role yields 403

For any guarded route and any role that is not in the route's allowed roles, a request carrying a valid token for that role returns 403. For any course-scoped route and any faculty user who does not teach the course, the response is 403.

**Validates: Requirements 1.3, 1.5, 1.6, 1.7, 2.6**

### Property 4: Student and faculty identity comes only from the JWT

For any route whose path starts with `/api/v1/students/me` or `/api/v1/faculty/me`, no path, query or body parameter is named `user_id`, `student_id` or `faculty_id`. For any integer values placed in extra `user_id`, `student_id` or `faculty_id` body fields of a student write request, the created record belongs to the student identified by the token.

**Validates: Requirements 2.1, 2.2, 2.3, 2.4**

### Property 5: Students only receive their own records

For any two distinct students A and B with data, and any query parameters sent to student-scoped GET routes, every record in the response to A's token belongs to A.

**Validates: Requirements 2.5, 5.4**

### Property 6: CORS origin list is explicit and never a wildcard

For any value of `CORS_ORIGINS` (including empty, whitespace-only, entries with spaces or trailing slashes, and entries equal to `*`), `get_cors_origins()` returns a non-empty list that contains no `*`, equals the trimmed non-empty non-wildcard entries when at least one exists, and equals the two Vite dev origins otherwise. For any origin not in that list, a response has no `Access-Control-Allow-Origin` header.

**Validates: Requirements 4.1, 4.2, 4.3, 4.4**

### Property 7: Response bodies never contain `password_hash`

For any route that returns a body and any role that is allowed on it, the response JSON contains no key named `password_hash` at any depth.

**Validates: Requirements 3.4, 5.8**

### Property 8: Seeding is idempotent

For any number n >= 1 of consecutive `seed()` runs on a migrated database, the row count of every table equals the row count after the first run, and all seeded user emails end with `@cms.example.test`.

**Validates: Requirements 7.2, 7.8**

## Error Handling

- **Unguarded route found by the inventory.** The test fails with the route's method and path. The fix is to add `Depends(require_role(...))` for the allowed roles, then update the audit document.
- **Wildcard or empty CORS configuration.** `get_cors_origins()` falls back to the Vite dev origins. A deployment that needs another origin sets it explicitly in `CORS_ORIGINS`.
- **Unhandled exceptions.** Unchanged: the handler logs only method, path and exception type, and returns `{"detail": "Internal server error"}` with status 500.
- **Gemini unavailable.** Unchanged: `/ai/ask` returns the fallback answer (`fallback: true`). The demo script quotes the exact text from `ai/assistant.py` at the time of writing, and `test_docs_deliverables.py` checks that the quoted text still appears in that module.
- **Frontend.** All Axios errors pass through `getErrorMessage`; no raw server text is shown for 5xx, and a non-string `detail` falls back to a generic message.
- **Test defects found by the new tests.** Per Requirement 5.9, the Backend is changed; the test is not weakened.

## Testing Strategy

PBT applies to the backend logic here: route metadata, the permission matrix, the CORS origin parser and the seed. It does not apply to documentation, CSS layout or the Frontend components, which use example tests. Library: `hypothesis` (already in `requirements.txt`). Each property test runs at least 100 examples (`@settings(max_examples=100)`) where the input is generated; Properties 1, 2 and 3 enumerate a finite set of routes with `pytest.mark.parametrize`, and use hypothesis only for the token and role generators. Each test carries a comment `# Feature: final-polish, Property N: <title>`.

All backend commands run inside `backend/venv` (Python 3.13).

**New backend test files**

| File | Covers |
|---|---|
| `test_route_guard_inventory.py` | Property 1, Property 4 (route parameter names), audit rows exist in `docs/security-audit.md` |
| `test_permission_matrix.py` | Properties 2, 3, 5, 7. Parameterized over `iter_routes`. Path params use placeholder ids; the guard runs before any database lookup and before body validation, so 401 and 403 are returned for empty `{}` bodies. |
| `test_cors.py` | Property 6 plus a preflight example (`DELETE` is rejected, allowed headers limited) |
| `test_input_validation.py` | Example-based 422 tests for login, attendance upsert, marks upsert, hostel application, review, room and bed creation, allocation, complaint and `/ai/ask`. Existing property tests already cover several; this file fills only gaps. |
| `test_unhandled_error.py` | Mounts a test-only route that raises, uses `TestClient(app, raise_server_exceptions=False)`, asserts 500 and body `{"detail": "Internal server error"}` |
| `test_seed_demo_gaps.py` | Property 8 and the four gap checks below |
| `test_docs_deliverables.py` | Doc existence and content: README links and setup commands, `demo-accounts.md` matches `DEMO_ACCOUNTS`, `demo-script.md` lists the 8 steps and reset procedure, `.env` in `.gitignore`, `.env.example` keys cover `Settings`, no secret patterns in `backend/app`, `frontend/src` and `docs` |
| `test_demo_flow.py` | Walks the 8 demo steps through the API with `fake_gemini` and checks each expected status (Requirement 8.6) |

**Seed gap check (`test_seed_demo_gaps.py`).** Runs `seed(db_session)` on the rolled-back session, then asserts:
1. At least one student has no row in `hostel_applications` (`student6` is the documented applicant).
2. At least one non-unavailable `hostel_beds` row has no active `hostel_allocations` row.
3. At least one student has attendance below 75 percent in at least one course, computed with the existing attendance service function so the rule is not duplicated.
4. At least one course has at least one `marks` row with `is_published = false`.
5. Every table listed in Requirement 7.3 has at least one row, and each of the four roles has at least one user.

**Frontend tests (Vitest, `npm test -- --run`).** Existing tests stay. Added:
- `errorMessage.test.js`: table of statuses and detail shapes to `{kind, message}`.
- `ResourceState.test.jsx`: loading status, network error with retry, 403, 404 with string detail, 422 with non-string detail, 500 without technical text, 401 renders nothing, empty state.
- `SubmitButton.test.jsx`: disabled and pending label while pending.
- `pages.shell.test.jsx`: every portal child route renders inside `PortalShell`.
- Extensions to existing `ProtectedRoute` and `PortalShell` tests for cross-role redirect and the mobile toggle.
- Interceptor test: a 401 clears `cms_token` and `cms_user` and redirects to `/login`.

**Manual checks (not automated).** 375 px width pass over each portal, and one full run of `docs/demo-script.md` against a freshly seeded database with a real `GEMINI_API_KEY`.
