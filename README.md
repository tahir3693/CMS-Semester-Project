# University Campus Management System (CMS)

Semester project for the Artificial Intelligence course (BSSE), International Islamic University Islamabad. One web application with role-based portals (student, faculty, hostel) over a shared PostgreSQL database. All demo data is fictional.

This branch (`spec/db-auth`) contains the database schema, authentication, role-based access control, the seed script and the React login shell.

## Prerequisites

- Python 3.13 (not 3.14)
- Node.js 18+
- PostgreSQL, with an empty database named `university_cms` already created

## Backend setup (Windows PowerShell)

```powershell
cd backend
python -m venv venv
.\venv\Scripts\activate
pip install -r requirements.txt
cd ..
Copy-Item .env.example .env      # then edit .env: DATABASE_URL, JWT_SECRET, GEMINI_API_KEY
cd backend
alembic upgrade head             # creates all tables
python seed.py                   # loads fictional demo data (safe to re-run)
uvicorn app.main:app --reload    # API at http://localhost:8000/api/v1
```

The `.env` file lives in the project root and is never committed.

## Frontend setup

```powershell
cd frontend
Copy-Item .env.example .env      # VITE_API_BASE_URL, default http://localhost:8000/api/v1
npm install
npm run dev                      # http://localhost:5173
```

## Tests

```powershell
cd backend
.\venv\Scripts\activate
pytest                           # needs PostgreSQL; creates and drops *_test databases

cd ..\frontend
npm test
```

## Demo accounts

| Role | Email | Password | Portal |
|---|---|---|---|
| student | `student1@cms.example.test` ... `student10@cms.example.test` | `Student@12345` | Student |
| faculty | `faculty1@cms.example.test`, `faculty2@cms.example.test` | `Faculty@12345` | Faculty |
| hostel_admin | `hostel@cms.example.test` | `Hostel@12345` | Hostel |
| system_admin | `admin@cms.example.test` | `Admin@12345` | None (shows a "no portal" message) |

## Documentation

- ER diagram: [docs/diagrams/er-diagram.md](docs/diagrams/er-diagram.md)
