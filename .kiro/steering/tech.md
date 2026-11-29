# Technology Stack and Rules

## Stack
- Frontend: React.js (Vite), JavaScript, Tailwind CSS, React Router, Axios
- Backend: Python 3.13 (NOT 3.14, some packages have no wheels yet), FastAPI, SQLAlchemy 2.x, Alembic (migrations), Pydantic v2- Database: PostgreSQL (one shared database for all portals)
- Auth: JWT access tokens, bcrypt password hashing, role-based access control (RBAC)
- AI: Google Gemini API called from the backend only
- Tools: VS Code/Kiro, Postman, pgAdmin, Git + GitHub
- Tests: pytest + httpx TestClient (backend), Vitest (frontend, optional)

## Non-negotiable rules
1. All authorization is enforced in the backend. Hiding buttons in React is never security.
2. Every endpoint that returns private data depends on `get_current_user` and a role guard (`require_role("student")` etc.).
3. Student-scoped endpoints derive the student from the JWT, never from a client-supplied ID. Faculty may only touch courses assigned to them.
4. Passwords are hashed with bcrypt. Never log or return `password_hash`.
5. Secrets (DB URL, JWT secret, Gemini key) live in `.env`, are listed in `.gitignore`, and are documented in `.env.example`.
6. The AI module never gets direct DB access. The backend fetches the authorized context, then sends only that context plus the question to Gemini. Never send passwords, hashes or other users' data.
7. Schema changes go through Alembic migrations.
8. Use one consistent name per concept across DB, API and UI (see structure.md).
9. Validate all input with Pydantic. Return clear errors without leaking stack traces.
10. Seed script creates fictional data only.
11. Always run backend commands inside backend/venv (Python 3.13). Activate it with .\venv\Scripts\activate before pip, alembic, pytest or uvicorn. Do not create additional virtual environments.

## Conventions
- REST, JSON, prefix `/api/v1`.
- Status codes: 401 unauthenticated, 403 wrong role or not your resource, 404 not found, 422 validation.
- Attendance percentage = present / total classes x 100. Grade rules live in one service function.
