"""Idempotent seed script. All data is fictional.

Run from ``backend/`` with the venv active:  ``python seed.py``

Users are upserted by email and other rows by their natural keys, so running
the script repeatedly creates no duplicates. Everything runs in one transaction.
"""
from datetime import date, time, timedelta

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.security import hash_password, verify_password
from app.models import (
    Announcement,
    Attendance,
    Complaint,
    Course,
    Enrollment,
    Faculty,
    HostelAllocation,
    HostelApplication,
    HostelBed,
    HostelRoom,
    Mark,
    Student,
    TimetableSlot,
    User,
)

# (role, email, password, full_name)
DEMO_ACCOUNTS = [
    ("system_admin", "admin@cms.example.test", "Admin@12345", "Sys Admin"),
    ("faculty", "faculty1@cms.example.test", "Faculty@12345", "Dr. Sana Malik"),
    ("faculty", "faculty2@cms.example.test", "Faculty@12345", "Dr. Imran Raza"),
    ("hostel_admin", "hostel@cms.example.test", "Hostel@12345", "Hamza Warden"),
]
STUDENT_NAMES = [
    "Aisha Khan", "Bilal Ahmed", "Chaudhry Danish", "Dua Fatima", "Eman Tariq",
    "Farhan Qureshi", "Gul Rukh", "Hira Sheikh", "Ibrahim Siddiqui", "Jawad Mirza",
]
STUDENT_PASSWORD = "Student@12345"
COURSES = [  # (code, title, faculty index)
    ("CS101", "Programming Fundamentals", 0),
    ("CS201", "Data Structures", 0),
    ("CS301", "Database Systems", 1),
    ("CS401", "Artificial Intelligence", 1),
]
ROOMS = [("A-101", 2), ("A-102", 2), ("B-201", 3)]
DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday"]


def student_email(i: int) -> str:
    return f"student{i}@cms.example.test"


def _upsert_user(db: Session, email: str, password: str, role: str, full_name: str) -> User:
    user = db.scalar(select(User).where(User.email == email))
    if user is None:
        user = User(email=email, password_hash=hash_password(password), role=role, full_name=full_name)
        db.add(user)
    else:
        user.role, user.full_name = role, full_name
        if not verify_password(password, user.password_hash):
            user.password_hash = hash_password(password)
    db.flush()
    return user


def _get_or_create(db: Session, model, lookup: dict, defaults: dict | None = None):
    obj = db.scalar(select(model).filter_by(**lookup))
    if obj is None:
        obj = model(**lookup, **(defaults or {}))
        db.add(obj)
        db.flush()
    return obj


def seed(db: Session) -> None:
    """Populate ``db`` (flushes only; the caller commits)."""
    accounts = {}
    for role, email, password, name in DEMO_ACCOUNTS:
        accounts[email] = _upsert_user(db, email, password, role, name)

    faculty = []
    for email, dept in (("faculty1@cms.example.test", "Computer Science"),
                        ("faculty2@cms.example.test", "Software Engineering")):
        faculty.append(_get_or_create(db, Faculty, {"user_id": accounts[email].id}, {"department": dept}))

    students = []
    for i, name in enumerate(STUDENT_NAMES, start=1):
        user = _upsert_user(db, student_email(i), STUDENT_PASSWORD, "student", name)
        students.append(_get_or_create(
            db, Student, {"user_id": user.id},
            {"roll_number": f"24-BSSE-{i:03d}", "program": "BSSE"},
        ))

    courses = [
        _get_or_create(db, Course, {"code": code}, {"title": title, "faculty_id": faculty[f].id})
        for code, title, f in COURSES
    ]

    for s in students:
        for c in courses:
            _get_or_create(db, Enrollment, {"student_id": s.id, "course_id": c.id})

    # Attendance: 10 class days per course; each student's pattern differs.
    start = date(2026, 9, 1)
    for si, s in enumerate(students):
        for ci, c in enumerate(courses):
            for d in range(10):
                if (d + si + ci) % (3 + si % 4) == 0:
                    status = "absent"
                elif d == 9 and si % 5 == 0:
                    status = "leave"
                else:
                    status = "present"
                _get_or_create(
                    db, Attendance,
                    {"student_id": s.id, "course_id": c.id, "attendance_date": start + timedelta(days=d)},
                    {"status": status},
                )

    # Marks.
    for si, s in enumerate(students):
        for ci, c in enumerate(courses):
            for kind, mx, base in (("quiz", 10, 6), ("midterm", 30, 18), ("assignment", 10, 7)):
                score = min(mx, base + (si * 3 + ci * 2) % (mx // 2 + 1))
                _get_or_create(
                    db, Mark,
                    {"student_id": s.id, "course_id": c.id, "assessment_type": kind},
                    {"score": score, "max_score": mx},
                )

    # Timetable.
    for ci, c in enumerate(courses):
        for day in (DAYS[ci % 4], DAYS[(ci + 2) % 4]):
            _get_or_create(
                db, TimetableSlot,
                {"course_id": c.id, "day_of_week": day, "start_time": time(9 + ci, 0)},
                {"end_time": time(10 + ci, 30)},
            )

    # Hostel rooms and beds.
    beds = []
    for number, cap in ROOMS:
        room = _get_or_create(db, HostelRoom, {"room_number": number}, {"capacity": cap})
        for b in range(1, cap + 1):
            beds.append(_get_or_create(db, HostelBed, {"room_id": room.id, "bed_label": f"Bed-{b}"}))

    # Hostel applications: one approved and allocated, one pending, one rejected.
    for s, status in ((students[0], "approved"), (students[1], "pending"), (students[2], "rejected")):
        app = db.scalar(select(HostelApplication).where(HostelApplication.student_id == s.id))
        if app is None:
            app = HostelApplication(student_id=s.id, status=status)
            db.add(app)
            db.flush()
        if status == "approved":
            _get_or_create(db, HostelAllocation, {"application_id": app.id}, {"bed_id": beds[0].id})

    _get_or_create(
        db, Complaint, {"student_id": students[0].id, "description": "Ceiling fan in room A-101 is not working."},
        {"status": "open"},
    )
    _get_or_create(
        db, Complaint, {"student_id": students[0].id, "description": "Corridor light flickers at night."},
        {"status": "resolved"},
    )

    # Announcements: one per course (by faculty) and one hostel notice.
    for c in courses:
        owner = next(f for f in faculty if f.id == c.faculty_id)
        _get_or_create(
            db, Announcement,
            {"title": f"{c.code}: Welcome", "posted_by_user_id": owner.user_id},
            {"course_id": c.id, "body": f"Welcome to {c.title}. Please check the timetable."},
        )
    _get_or_create(
        db, Announcement,
        {"title": "Hostel: Room allocation notice", "posted_by_user_id": accounts["hostel@cms.example.test"].id},
        {"course_id": None, "body": "Room allocations for the new semester are now open."},
    )


def main() -> None:
    from app.database import SessionLocal

    with SessionLocal() as db:
        with db.begin():
            seed(db)
    print("Seed complete (fictional data only). Demo accounts:")
    print(f"{'role':<14}{'email':<30}password")
    for role, email, password, _ in DEMO_ACCOUNTS:
        print(f"{role:<14}{email:<30}{password}")
    print(f"{'student':<14}{student_email(1) + ' (1..10)':<30}{STUDENT_PASSWORD}")


if __name__ == "__main__":
    main()
