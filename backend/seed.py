"""Idempotent seed script. All data is fictional.

Run from ``backend/`` with the venv active:  ``python seed.py``

Users are upserted by email and other rows by their natural keys, so running
the script repeatedly creates no duplicates. Everything runs in one transaction.
"""
from datetime import date, datetime, time, timedelta, timezone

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

# Named demo records shared by tests and docs (all fictional).
DEMO_APPLICANT_EMAIL = "student6@cms.example.test"  # no hostel application; applies in the demo
DEMO_PENDING_EMAIL = "student2@cms.example.test"  # pending hostel application
DEMO_FACULTY_EMAIL = "faculty1@cms.example.test"  # teaches CS101 (unpublished final mark)
LOW_ATTENDANCE_STUDENT_INDEX = 9  # student10 ...
LOW_ATTENDANCE_COURSE_CODE = "CS201"  # ... has 6 present of 10 classes (60%) here
COURSES = [  # (code, title, faculty index)
    ("CS101", "Programming Fundamentals", 0),
    ("CS201", "Data Structures", 0),
    ("CS301", "Database Systems", 1),
    ("CS401", "Artificial Intelligence", 1),
    ("CS501", "Machine Learning", 1),
]
NOT_ENROLLED_CODE = "CS501"  # the first demo student is deliberately not enrolled here
BASE_TS = datetime(2026, 9, 1, 9, 0, tzinfo=timezone.utc)
# (building, room number, bed labels); capacity always equals the number of beds.
ROOMS = [
    ("Block A", "A-101", ["Bed-1", "Bed-2"]),
    ("Block A", "A-102", ["Bed-1", "Bed-2"]),
    ("Block B", "B-201", ["Bed-1", "Bed-2", "Bed-3"]),
    ("Block B", "B-202", ["Bed-1", "Bed-2"]),
]
UNAVAILABLE_BEDS = {("B-202", "Bed-2")}  # under maintenance
DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday"]
TIMETABLE_ROOMS = ["Room C-101", "Room C-102", "Lab L-1", "Room C-201", "Lab L-2"]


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


def _is_enrolled(student_index: int, course: Course) -> bool:
    return not (student_index == 0 and course.code == NOT_ENROLLED_CODE)


def seed(db: Session) -> None:
    """Populate ``db`` (flushes only; the caller commits)."""
    accounts = {}
    for role, email, password, name in DEMO_ACCOUNTS:
        accounts[email] = _upsert_user(db, email, password, role, name)

    faculty = []
    for email, dept in ((DEMO_FACULTY_EMAIL, "Computer Science"),
                        ("faculty2@cms.example.test", "Software Engineering")):
        faculty.append(_get_or_create(db, Faculty, {"user_id": accounts[email].id}, {"department": dept}))

    students = []
    for i, name in enumerate(STUDENT_NAMES, start=1):
        user = _upsert_user(db, student_email(i), STUDENT_PASSWORD, "student", name)
        students.append(_get_or_create(
            db, Student, {"user_id": user.id},
            {"roll_number": f"24-BSSE-{i:03d}", "program": "BSSE"},
        ))

    # Only the first demo student has contact details; the others stay null.
    for i, s in enumerate(students):
        s.semester = 5 + i % 2
    students[0].phone = "+92-300-0000001"
    students[0].address = "House 1, Street 1, Sector H-10, Islamabad (fictional)"
    db.flush()

    courses = [
        _get_or_create(db, Course, {"code": code}, {"title": title, "faculty_id": faculty[f].id})
        for code, title, f in COURSES
    ]

    for si, s in enumerate(students):
        for c in courses:
            if _is_enrolled(si, c):
                _get_or_create(db, Enrollment, {"student_id": s.id, "course_id": c.id})

    # Attendance: 10 class days per course; each student's pattern differs.
    # The first course always has a present/absent/leave mix for every student.
    start = date(2026, 9, 1)
    for si, s in enumerate(students):
        for ci, c in enumerate(courses):
            if not _is_enrolled(si, c):
                continue
            for d in range(10):
                if ci == 0:
                    status = {1: "absent", 2: "leave"}.get(d, "present")
                elif si == LOW_ATTENDANCE_STUDENT_INDEX and c.code == LOW_ATTENDANCE_COURSE_CODE:
                    status = "absent" if d < 4 else "present"  # 60%, below the 75% threshold
                elif (d + si + ci) % (3 + si % 4) == 0:
                    status = "absent"
                elif d == 9 and si % 5 == 0:
                    status = "leave"
                else:
                    status = "present"
                att = _get_or_create(
                    db, Attendance,
                    {"student_id": s.id, "course_id": c.id, "attendance_date": start + timedelta(days=d)},
                    {"status": status},
                )
                att.status = status

    # Marks: quizzes and midterms are published with distinct published_at;
    # assignments stay unpublished.
    for si, s in enumerate(students):
        for ci, c in enumerate(courses):
            if not _is_enrolled(si, c):
                continue
            for kind, mx, base in (("quiz", 10, 6), ("midterm", 30, 18), ("assignment", 10, 7)):
                score = min(mx, base + (si * 3 + ci * 2) % (mx // 2 + 1))
                mark = _get_or_create(
                    db, Mark,
                    {"student_id": s.id, "course_id": c.id, "assessment_type": kind},
                    {"score": score, "max_score": mx},
                )
                if kind == "assignment":
                    mark.is_published, mark.published_at = False, None
                else:
                    mark.is_published = True
                    mark.published_at = BASE_TS + timedelta(days=5 + ci * 2 + (kind == "midterm"))

    # Faculty-portal demo data for the first faculty course (CS101).
    # Attendance there is 80% for everyone, so marks decide the status:
    # student 8 is At Risk (15 of 50), student 7 Needs Attention (26 of 50),
    # all others stay Normal (>= 60%).
    first_course = courses[0]
    for si, (quiz, midterm, assignment) in {8: (4, 8, 3), 7: (6, 14, 6)}.items():
        for kind, score in (("quiz", quiz), ("midterm", midterm), ("assignment", assignment)):
            mark = db.scalar(select(Mark).where(
                Mark.student_id == students[si].id,
                Mark.course_id == first_course.id,
                Mark.assessment_type == kind,
            ))
            mark.score = score
    # One unpublished final mark (student 3 stays Normal: 71 of 100).
    final = _get_or_create(
        db, Mark,
        {"student_id": students[3].id, "course_id": first_course.id, "assessment_type": "final"},
        {"score": 40, "max_score": 50},
    )
    final.score, final.max_score = 40, 50
    final.is_published, final.published_at = False, None
    db.flush()

    # Timetable.
    for ci, c in enumerate(courses):
        for day in (DAYS[ci % 4], DAYS[(ci + 2) % 4]):
            _get_or_create(
                db, TimetableSlot,
                {"course_id": c.id, "day_of_week": day, "start_time": time(9 + ci, 0)},
                {"end_time": time(10 + ci, 30)},
            ).room = TIMETABLE_ROOMS[(ci + DAYS.index(day)) % len(TIMETABLE_ROOMS)]

    # Hostel rooms and beds (capacity == number of beds, two buildings).
    beds = {}
    for building, number, labels in ROOMS:
        room = _get_or_create(db, HostelRoom, {"room_number": number}, {"capacity": len(labels)})
        room.building, room.capacity = building, len(labels)
        for label in labels:
            bed = _get_or_create(db, HostelBed, {"room_id": room.id, "bed_label": label})
            bed.is_unavailable = (number, label) in UNAVAILABLE_BEDS
            beds[(number, label)] = bed
    db.flush()

    # Hostel applications: (student, status, room type, bed to allocate or None).
    #  student 0: approved + allocated; 1: pending; 2: rejected (with reason);
    #  3: approved + allocated; 4: approved, not yet allocated.
    applications = {}
    for si, status, room_type, bed_key in (
        (0, "approved", "double", ("A-101", "Bed-1")),
        (1, "pending", "single", None),
        (2, "rejected", "shared", None),
        (3, "approved", "double", ("A-102", "Bed-1")),
        (4, "approved", "single", None),
    ):
        s = students[si]
        app = db.scalar(select(HostelApplication).where(HostelApplication.student_id == s.id))
        if app is None:
            app = HostelApplication(student_id=s.id, status=status, preferred_room_type=room_type)
            db.add(app)
            db.flush()
        app.preferred_room_type = room_type
        if status == "rejected":
            app.rejection_reason = "Room capacity is full for the current semester."
        if bed_key is not None:
            _get_or_create(db, HostelAllocation, {"application_id": app.id}, {"bed_id": beds[bed_key].id})
        applications[si] = app

    # Complaints: one per status, only for students with an active allocation.
    hostel_admin = accounts["hostel@cms.example.test"]
    resolved_at = BASE_TS + timedelta(days=7)
    for si, text, status, assignee, note in (
        (0, "Ceiling fan in room A-101 is not working.", "open", None, None),
        (0, "Corridor light flickers at night.", "resolved", None, "Light fitting replaced."),
        (3, "Water leaks from the tap in room A-102.", "in_progress", hostel_admin, None),
    ):
        c = _get_or_create(db, Complaint, {"student_id": students[si].id, "description": text}, {"status": status})
        c.status = status
        c.assigned_to_user_id = assignee.id if assignee else None
        c.resolved_at = resolved_at if status == "resolved" else None
        c.resolution_note = note
    db.flush()
    # Announcements: one per course (by faculty) and one hostel notice, distinct created_at.
    for ci, c in enumerate(courses):
        owner = next(f for f in faculty if f.id == c.faculty_id)
        ann = _get_or_create(
            db, Announcement,
            {"title": f"{c.code}: Welcome", "posted_by_user_id": owner.user_id},
            {"course_id": c.id, "body": f"Welcome to {c.title}. Please check the timetable."},
        )
        ann.created_at = BASE_TS + timedelta(days=ci)
    ann = _get_or_create(
        db, Announcement,
        {"title": "Hostel: Room allocation notice", "posted_by_user_id": accounts["hostel@cms.example.test"].id},
        {"course_id": None, "body": "Room allocations for the new semester are now open."},
    )
    ann.created_at = BASE_TS + timedelta(days=len(courses))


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
