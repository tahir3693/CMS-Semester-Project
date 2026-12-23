"""Feature: ai-assistant, Property 3: Student context contains no other user's records.

**Validates: Requirements 4.1, 4.8, 7.5, 10.1, 10.2**
"""
import json
import uuid
from datetime import date, timedelta

from hypothesis import HealthCheck, given, settings, strategies as st

from app.models.attendance import Attendance
from app.models.course import Course
from app.models.enrollment import Enrollment
from app.models.hostel_allocation import HostelAllocation
from app.models.hostel_application import HostelApplication
from app.models.hostel_bed import HostelBed
from app.models.hostel_room import HostelRoom
from app.models.mark import Mark
from app.models.student import Student
from app.models.user import User
from app.services.ai_context import build_student_context

MAX = 4
BASE_DAY = date(2024, 1, 1)
ATT = st.sampled_from(["present", "absent", "leave"])
MARK = st.tuples(st.booleans(), st.integers(min_value=0, max_value=10))
APP_STATUS = st.sampled_from([None, "pending", "approved", "rejected"])


def _grid(cell):
    return st.lists(st.lists(cell, min_size=MAX, max_size=MAX), min_size=MAX, max_size=MAX)


@settings(
    max_examples=100,
    deadline=None,
    suppress_health_check=list(HealthCheck),
)
@given(
    n_students=st.integers(min_value=2, max_value=MAX),
    n_courses=st.integers(min_value=1, max_value=MAX),
    enrolled=_grid(st.booleans()),
    attendance=_grid(st.lists(ATT, max_size=4)),
    marks=_grid(st.lists(MARK, max_size=3)),
    hostel=st.lists(APP_STATUS, min_size=MAX, max_size=MAX),
)
def test_student_context_contains_no_other_users_records(
    db_session, users, n_students, n_courses, enrolled, attendance, marks, hostel
):
    # Feature: ai-assistant, Property 3: Student context contains no other user's records
    nested = db_session.begin_nested()
    try:
        db = db_session
        tag = uuid.uuid4().hex[:8]

        courses = []
        for c in range(n_courses):
            course = Course(code=f"K{tag}{c}", title=f"Title{tag}c{c}", faculty_id=users["faculty"].faculty_row.id)
            db.add(course)
            courses.append(course)
        db.flush()

        students = []  # (user, student, unique_values)
        for s in range(n_students):
            user = User(
                email=f"iso.{tag}.{s}@example.test",
                password_hash="not-a-real-hash",
                role="student",
                full_name=f"Name{tag}n{s}",
            )
            db.add(user)
            db.flush()
            student = Student(user_id=user.id, roll_number=f"R{tag}{s}", program="BSSE")
            db.add(student)
            db.flush()
            students.append((user, student))

        values = {s: {students[s][0].full_name, students[s][1].roll_number} for s in range(n_students)}
        enrolled_codes = {s: [] for s in range(n_students)}

        for s, (user, student) in enumerate(students):
            for c, course in enumerate(courses):
                # Rows for non-enrolled courses are added too (adversarial).
                if enrolled[s][c]:
                    db.add(Enrollment(student_id=student.id, course_id=course.id))
                    enrolled_codes[s].append(course.code)
                for d, status in enumerate(attendance[s][c]):
                    db.add(
                        Attendance(
                            student_id=student.id,
                            course_id=course.id,
                            attendance_date=BASE_DAY + timedelta(days=d),
                            status=status,
                        )
                    )
                for m, (published, score) in enumerate(marks[s][c]):
                    db.add(
                        Mark(
                            student_id=student.id,
                            course_id=course.id,
                            assessment_type=["quiz", "assignment", "midterm"][m],
                            score=score,
                            max_score=10,
                            is_published=published,
                        )
                    )
            status = hostel[s]
            if status is not None:
                reason = f"Reason{tag}s{s}" if status == "rejected" else None
                app = HostelApplication(
                    student_id=student.id,
                    status=status,
                    rejection_reason=reason,
                    special_requirements=f"Special{tag}s{s}",
                )
                db.add(app)
                db.flush()
                values[s].add(f"Special{tag}s{s}")
                if reason:
                    values[s].add(reason)
                if status == "approved":
                    room = HostelRoom(
                        room_number=f"Rm{tag}{s}", capacity=1, building=f"Bld{tag}{s}"
                    )
                    db.add(room)
                    db.flush()
                    bed = HostelBed(room_id=room.id, bed_label=f"Bed{tag}{s}")
                    db.add(bed)
                    db.flush()
                    db.add(HostelAllocation(application_id=app.id, bed_id=bed.id, active=True))
                    values[s].update({f"Rm{tag}{s}", f"Bld{tag}{s}", f"Bed{tag}{s}"})
        db.flush()

        # Codes of courses owned by other students only are also off limits.
        for s, (user, _student) in enumerate(students):
            ctx = build_student_context(db, user)
            text = json.dumps(ctx, sort_keys=True, ensure_ascii=False)

            assert sorted(c["code"] for c in ctx["courses"]) == sorted(enrolled_codes[s])
            assert ctx["student"] == {
                "name": user.full_name,
                "roll_number": students[s][1].roll_number,
            }
            for other in range(n_students):
                if other == s:
                    continue
                for value in values[other]:
                    assert value not in text, (s, other, value)
            for c, course in enumerate(courses):
                if not enrolled[s][c]:
                    assert course.code not in text
            for other, (ouser, _) in enumerate(students):
                assert ouser.email not in text
    finally:
        nested.rollback()


