# University Campus Management System (CMS)

Semester project for the Artificial Intelligence course (BSSE), International Islamic University Islamabad. One web application with three role-based portals over a single shared PostgreSQL database. All demo data is fictional.

| Portal | Role | What it does |
|---|---|---|
| Student | `student` | Profile, courses, timetable, attendance, published results, announcements, hostel application and status, hostel complaints, AI assistant |
| Faculty | `faculty` | Assigned courses, enrolled students, mark attendance, enter and publish marks, course announcements, student performance insights, AI assistant |
| Hostel | `hostel_admin` | Review applications, manage rooms and beds, allocate beds, resolve complaints, hostel announcements |

A fourth role, `system_admin`, has a seeded account only and no portal.

The **AI Campus Assistant** is part of the Student and Faculty portals. The backend fetches only the data the logged-in user is allowed to see and sends that context plus the question to Google Gemini. The assistant is read-only and never changes grades, approvals or allocations. Without a valid `GEMINI_API_KEY` it returns a fallback message.

## Prerequisites

- Python 3.13 (not 3.14)
- Node.js 18 or later
- PostgreSQL, with an empty database named `university_cms` already created

## Backend setup (Windows PowerShell)

```powershell
cd backend
python -m venv venv
.\venv\Scripts\activate
pip install -r requirements.txt
cd ..
Copy-Item .env.example .env      # then edit .env (see "Environment variables")
cd backend
alembic upgrade head             # creates all tables
python seed.py                   # loads fictional demo data (safe to re-run)
uvicorn app.main:app --reload
```

- API: http://localhost:8000/api/v1
- Interactive docs: http://localhost:8000/docs
- Health check: http://localhost:8000/health

Always run backend commands inside `backend/venv`. The `.env` file lives in the project root and is never committed.

## Frontend setup

```powershell
cd frontend
Copy-Item .env.example .env
npm install
npm run dev
```

The app is served at http://localhost:5173. Sign in with a demo account (below).

## Environment variables

Backend variables are read from the root `.env` (template: [.env.example](.env.example)). Use placeholders in `.env.example` and real values only in `.env`.

| Variable | Purpose |
|---|---|
| `DATABASE_URL_LOCAL` | Local PostgreSQL connection string, listed in `.env.example`, format `postgresql+psycopg2://user:password@localhost:5432/university_cms`. |
| `DATABASE_URL` | Connection string the backend reads at startup. Set it to the same value as `DATABASE_URL_LOCAL`. |
| `JWT_SECRET` | Secret used to sign access tokens. Use a long random string. |
| `JWT_EXPIRE_MINUTES` | Access token lifetime in minutes (default `60`). |
| `GEMINI_API_KEY` | Google Gemini API key for the AI assistant. Leave empty to get the fallback answer. |
| `GEMINI_MODEL` | Gemini model name (default `gemini-2.5-flash`). |
| `CORS_ORIGINS` | Comma-separated browser origins allowed to call the API (default `http://localhost:5173,http://127.0.0.1:5173`). A `*` entry is ignored. |

Frontend variable, set in `frontend/.env` (template: [frontend/.env.example](frontend/.env.example)):

| Variable | Purpose |
|---|---|
| `VITE_API_URL` | Base URL of the backend (default `http://localhost:8000`). |

## Tests

```powershell
# Backend (needs PostgreSQL; creates and drops *_test databases)
cd backend
.\venv\Scripts\activate
pytest

# Frontend
cd ..\frontend
npm test
```

`npm test` already runs `vitest --run` (a single non-watch run), so do not append `-- --run`.

## Demo accounts

These are **fictional demo credentials** that exist only after `python seed.py` has run. Do not reuse them anywhere real.

| Role | Email | Password (fictional) | Portal |
|---|---|---|---|
| student | `student1@cms.example.test` ... `student10@cms.example.test` | `Student@12345` | Student |
| faculty | `faculty1@cms.example.test`, `faculty2@cms.example.test` | `Faculty@12345` | Faculty |
| hostel_admin | `hostel@cms.example.test` | `Hostel@12345` | Hostel |
| system_admin | `admin@cms.example.test` | `Admin@12345` | None (shows a "no portal" message) |

## Documentation

- [Demo accounts](docs/demo-accounts.md)
- [Demo script](docs/demo-script.md): step-by-step walkthrough and reset procedure
- [Security audit](docs/security-audit.md): per-route guard review
- [ER diagram](docs/diagrams/er-diagram.md)

## Project structure

```
University-CMS/
├── frontend/
│   └── src/
│       ├── components/        Navbar, Sidebar, DashboardCard, ProtectedRoute
│       ├── pages/
│       │   ├── auth/          Login
│       │   ├── student/       Student portal pages
│       │   ├── faculty/       Faculty portal pages
│       │   └── hostel/        Hostel portal pages
│       ├── services/api.js    Axios instance with JWT interceptor
│       ├── context/AuthContext.jsx
│       └── App.jsx
├── backend/
│   ├── app/
│   │   ├── routers/    auth, students, faculty, courses, attendance, marks, hostel, announcements, ai
│   │   ├── models/     one file per entity
│   │   ├── schemas/    Pydantic schemas
│   │   ├── services/   business logic (attendance, allocation rules, AI context builder)
│   │   ├── ai/         assistant.py, performance.py
│   │   ├── core/       config.py, security.py, deps.py
│   │   ├── database.py
│   │   └── main.py
│   ├── alembic/        migrations
│   ├── seed.py         fictional demo data
│   ├── tests/
│   └── requirements.txt
├── docs/               demo accounts, demo script, security audit, diagrams/
├── .env.example
└── README.md
```

All endpoints use the `/api/v1` prefix. Authorization is enforced in the backend with JWT access tokens and role guards.
