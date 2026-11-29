# Project Structure and Naming

```
University-CMS/
├── frontend/
│   └── src/
│       ├── components/        Navbar, Sidebar, DashboardCard, ProtectedRoute
│       ├── pages/
│       │   ├── auth/          Login
│       │   ├── student/       Dashboard, Profile, Courses, Timetable, Attendance, Results, Hostel, Announcements, Assistant
│       │   ├── faculty/       Dashboard, Courses, Attendance, Marks, Announcements, Insights, Assistant
│       │   └── hostel/        Dashboard, Applications, Rooms, Allocation, Complaints
│       ├── services/api.js    Axios instance with JWT interceptor
│       ├── context/AuthContext.jsx
│       └── App.jsx
├── backend/
│   ├── app/
│   │   ├── routers/    auth, students, faculty, courses, attendance, marks, hostel, announcements, ai
│   │   ├── models/     one file per entity
│   │   ├── schemas/    Pydantic schemas
│   │   ├── services/   business logic (attendance calc, allocation rules, AI context builder)
│   │   ├── ai/         assistant.py, performance.py
│   │   ├── core/       config.py, security.py, deps.py (get_current_user, require_role)
│   │   ├── database.py
│   │   └── main.py
│   ├── alembic/
│   ├── seed.py
│   ├── tests/
│   └── requirements.txt
├── docs/               SDD, requirements, ER diagram, diagrams/
├── .env.example
└── README.md
```

## Database tables (snake_case, plural)
users, students, faculty, courses, enrollments, attendance, marks, timetable_slots, announcements, hostel_rooms, hostel_beds, hostel_applications, hostel_allocations, complaints, ai_chat_logs

- Separate tables linked to `users` by `user_id` (follow the ER diagram, not class inheritance).
- Roles: `student`, `faculty`, `hostel_admin`, `system_admin`.
- Application status: `pending`, `approved`, `rejected`. Complaint status: `open`, `in_progress`, `resolved`.
- Attendance status: `present`, `absent`, `leave`.

## API naming
`/api/v1/auth/login`, `/api/v1/students/me`, `/api/v1/students/me/attendance`, `/api/v1/faculty/me/courses`, `/api/v1/courses/{id}/attendance`, `/api/v1/hostel/applications`, `/api/v1/hostel/rooms`, `/api/v1/ai/ask`

## Git
One branch per spec (`spec/db-auth`, `spec/student-portal`, ...). Small commits. Merge to `main` only after tests pass.
