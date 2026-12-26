# Implementation Plan: final-polish

## Overview

Backend work runs inside `backend/venv` (Python 3.13). Frontend tests run with `npm test -- --run` in `frontend`. Order: guard tagging and route inventory, CORS fix, backend permission and validation tests, seed gaps, frontend states, page audit, docs, demo-flow test, final run.

## Tasks

- [x] 1. Tag role guards and build the route inventory
  - [x] 1.1 Tag `require_role` closures in `backend/app/core/deps.py`
    - Set `_guard.allowed_roles = frozenset(roles)` and `_guard.is_role_guard = True`; behaviour unchanged
    - _Requirements: 1.1, 1.4_
  - [x] 1.2 Create `backend/tests/route_inventory.py`
    - `RouteInfo` dataclass, `iter_routes`, `find_role_guards` (recursive over `dependant.dependencies`), `PUBLIC_ALLOWLIST`, course-scoped detection via `get_assigned_course`, and a `--markdown` CLI that prints the audit table
    - Skip `/docs`, `/redoc`, `/openapi.json`, `/docs/oauth2-redirect`
    - _Requirements: 1.1_
  - [x] 1.3 Write property test for guard coverage in `backend/tests/test_route_guard_inventory.py`
    - **Property 1: Every route is guarded or explicitly public**
    - **Validates: Requirements 1.1, 1.4, 2.6**
  - [x] 1.4 Write property test for identity parameters in the same file
    - **Property 4: Student and faculty identity comes only from the JWT** (route parameter names part)
    - **Validates: Requirements 2.1, 2.2, 2.3**
  - [x] 1.5 Fix any unguarded route found by 1.3, or confirm none
    - Add `Depends(require_role(...))` where missing, including the role check on `POST /api/v1/courses/{course_id}/announcements` and `/api/v1/ai/ask`
    - _Requirements: 1.4, 1.6, 1.7_

- [x] 2. Restrict CORS in `backend/app/main.py`
  - [x] 2.1 Update CORS configuration
    - Drop `*` entries in `get_cors_origins()`, keep fallback to the two Vite dev origins, set `allow_methods=["GET","POST","PATCH","OPTIONS"]` and `allow_headers=["Authorization","Content-Type"]`
    - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.5_
  - [x] 2.2 Write property test in `backend/tests/test_cors.py`
    - **Property 6: CORS origin list is explicit and never a wildcard**, plus a preflight example (`DELETE` rejected, unlisted origin gets no `Access-Control-Allow-Origin`)
    - **Validates: Requirements 4.1, 4.2, 4.3, 4.4**

- [x] 3. Backend permission and validation tests
  - [x] 3.1 Write `backend/tests/test_permission_matrix.py`
    - Parameterize over `iter_routes`; for every route assert 401 with no token, 403 for each disallowed role, and 403 for a faculty user on a course they do not teach (course-scoped routes)
    - **Property 2: Missing or invalid credentials yield 401**
    - **Property 3: Disallowed role yields 403**
    - **Validates: Requirements 1.2, 1.3, 1.5, 1.6, 1.7, 2.6, 5.2, 5.3, 5.5**
  - [x] 3.2 Add ownership and leak tests in `test_permission_matrix.py`
    - **Property 5: Students only receive their own records** (two students, extra query parameters, attendance, results, hostel application, complaints)
    - **Property 7: Response bodies never contain `password_hash`**
    - Ignore client-supplied `user_id`, `student_id`, `faculty_id` body fields on student write routes
    - **Validates: Requirements 2.4, 2.5, 3.4, 5.4, 5.8**
  - [x] 3.3 Write `backend/tests/test_input_validation.py`
    - 422 tests for login, attendance upsert, marks upsert, hostel application, hostel review, room and bed creation, allocation, complaint and `/ai/ask`; fill only gaps not already covered
    - _Requirements: 5.6_
  - [x] 3.4 Write `backend/tests/test_unhandled_error.py`
    - Test-only route that raises; `TestClient(app, raise_server_exceptions=False)`; assert 500 and `{"detail": "Internal server error"}`
    - _Requirements: 3.5_
  - [x] 3.5 Fix Backend defects found by the new tests
    - Change the Backend, not the tests (no weakening)
    - _Requirements: 5.9_

- [x] 4. Checkpoint: backend security and tests
  - Run `pytest` in `backend/venv` for the new files and confirm they pass; ask the user if questions arise.

- [x] 5. Seed data and demo accounts
  - [x] 5.1 Update `backend/seed.py`
    - Add constants `DEMO_APPLICANT_EMAIL`, `DEMO_PENDING_EMAIL`, `DEMO_FACULTY_EMAIL`, expose `DEMO_ACCOUNTS`; ensure at least one student under 75 percent attendance (adjust student 10 in CS201 if the gap test finds none); keep fictional names and `cms.example.test`
    - _Requirements: 7.1, 7.3, 7.4, 7.5, 7.6, 7.7, 7.8_
  - [x] 5.2 Write `backend/tests/test_seed_demo_gaps.py`
    - Check: a student with no hostel application, a vacant bed, a student under 75 percent (using the attendance service), a course with unpublished marks, every Requirement 7.3 table non-empty, all four roles present
    - _Requirements: 7.1, 7.3, 7.4, 7.5, 7.6, 7.7_
  - [x] 5.3 Write property test for seed idempotence in the same file
    - **Property 8: Seeding is idempotent** (n runs, equal row counts, emails end with `@cms.example.test`)
    - **Validates: Requirements 7.2, 7.8**

- [x] 6. Frontend error, empty and submit states
  - [x] 6.1 Create `frontend/src/utils/errorMessage.js`
    - `getErrorMessage(error)` returning `{ kind, message }` per the design table
    - _Requirements: 6.7, 6.9, 6.10, 6.11_
  - [x] 6.2 Write `frontend/src/utils/errorMessage.test.js`
    - Table of statuses and detail shapes
    - _Requirements: 6.7, 6.9, 6.10, 6.11_
  - [x] 6.3 Create `EmptyState.jsx` and `SubmitButton.jsx` in `frontend/src/components`
    - `SubmitButton` disables and shows `pendingLabel` while `pending`
    - _Requirements: 6.6, 6.12_
  - [x] 6.4 Update `ResourceState.jsx`
    - Use `getErrorMessage`, show Retry for network, server and unknown, render nothing for 401, add optional `empty`, `emptyTitle`, `emptyHint` props
    - _Requirements: 6.5, 6.6, 6.7, 6.8, 6.9, 6.10, 6.11_
  - [x] 6.5 Write `ResourceState.test.jsx` and `SubmitButton.test.jsx`
    - Loading, network error with retry, 403, 404 string detail, 422 non-string detail, 500 with no technical text, 401 renders nothing, empty state, pending button
    - _Requirements: 6.5, 6.6, 6.7, 6.9, 6.10, 6.11, 6.12_
  - [x] 6.6 Write interceptor and redirect tests
    - 401 clears `cms_token` and `cms_user` and redirects to `/login`; `ProtectedRoute` redirects a cross-role visit to the user's dashboard; `PortalShell` toggle opens and closes the sidebar
    - _Requirements: 6.3, 6.8, 6.13_

- [x] 7. Page audit and polish
  - [x] 7.1 Audit every page in `pages/student`, `pages/faculty`, `pages/hostel`
    - Ensure each renders inside `PortalShell`, passes `useApiResource` results through `ResourceState`, wraps raw tables in `DataTable` or `overflow-x-auto`, adds `min-w-0` on flex children, names the items in empty messages, and uses `SubmitButton` on forms
    - _Requirements: 6.1, 6.2, 6.4, 6.5, 6.6, 6.12_
  - [x] 7.2 Write `frontend/src/pages.shell.test.jsx`
    - Render the `App.jsx` route tree with mocked `api`; assert every portal child route renders inside `PortalShell`
    - _Requirements: 6.1_

- [x] 8. Checkpoint: frontend
  - Run `npm test -- --run` in `frontend`; ask the user if questions arise.

- [x] 9. Documentation deliverables
  - [x] 9.1 Generate and write `docs/security-audit.md`
    - Run `python -m tests.route_inventory --markdown`; add identity-source, secrets, CORS, error-handling sections and the fixes made
    - _Requirements: 1.1, 2.3, 3.1_
  - [x] 9.2 Write `docs/demo-accounts.md`
    - One account per role plus `student1`..`student10`, fictional-data notice, "exists only after `python seed.py`" notice, matching `DEMO_ACCOUNTS`
    - _Requirements: 3.6, 7.9, 7.10, 7.11_
  - [x] 9.3 Write `docs/demo-script.md`
    - Preconditions, the 8 ordered steps (account, page, action, expected result), AI example question and answer shape, Gemini fallback text quoted from `ai/assistant.py`, reset procedure (`alembic downgrade base`, `alembic upgrade head`, `python seed.py`), 375 px pre-flight check
    - _Requirements: 8.1, 8.2, 8.3, 8.4, 8.5, 8.7_
  - [x] 9.4 Rewrite `README.md`
    - Project description, prerequisites, backend and frontend setup and run commands with URLs, every `.env.example` variable and `VITE_API_URL`, test commands, links to the three docs and the ER diagram, structure overview, remove the single-branch statement, label demo passwords as fictional
    - _Requirements: 3.6, 9.1, 9.2, 9.3, 9.4, 9.5, 9.6, 9.7, 9.8, 9.9_
  - [x] 9.5 Check `.gitignore` and `.env.example`
    - `.env` ignored, every `Settings` variable documented with placeholders only
    - _Requirements: 3.2, 3.3_
  - [x] 9.6 Write `backend/tests/test_docs_deliverables.py`
    - Doc existence and content checks, audit rows match the inventory, quoted fallback text still in `ai/assistant.py`, no secret patterns in `backend/app`, `frontend/src`, `docs`
    - _Requirements: 3.1, 3.2, 3.3, 7.11, 8.7, 9.7_

- [x] 10. Demo flow test
  - [x] 10.1 Write `backend/tests/test_demo_flow.py`
    - Walk the 8 demo steps through the API with `fake_gemini` on freshly seeded data and assert each expected status
    - _Requirements: 8.3, 8.6_

- [x] 11. Final checkpoint
  - Run full `pytest` in `backend/venv` and `npm test -- --run` in `frontend`; fix failures in the code, not the tests; do the manual 375 px pass and one run of `docs/demo-script.md` with a real `GEMINI_API_KEY`; ask the user if questions arise.
  - _Requirements: 5.1, 5.10, 6.2, 8.6_

## Task Dependency Graph

```json
{
"waves": [
  { "id": 0, "tasks": ["1.1", "2.1", "5.1", "6.1", "6.3"] },
  { "id": 1, "tasks": ["1.2", "2.2", "5.2", "6.2", "6.4"] },
  { "id": 2, "tasks": ["1.3", "1.4", "1.5", "5.3", "6.5", "6.6", "7.1"] },
  { "id": 3, "tasks": ["3.1", "3.3", "3.4", "7.2"] },
  { "id": 4, "tasks": ["3.2", "3.5"] },
  { "id": 5, "tasks": ["4", "8"] },
  { "id": 6, "tasks": ["9.1", "9.2", "9.3", "9.4", "9.5", "10.1"] },
  { "id": 7, "tasks": ["9.6"] },
  { "id": 8, "tasks": ["11"] }
]
}
```

## Notes

- Tasks marked with `*` are optional tests and can be skipped for a faster MVP, but they back the correctness properties in the design.
- Backend commands run inside `backend/venv` (Python 3.13); do not create another virtual environment.
- Fix defects in the application code, never by weakening tests.
- Checkpoints (tasks 4, 8, 11) pause for user questions before moving on.
- All demo data is fictional and uses the `cms.example.test` domain.