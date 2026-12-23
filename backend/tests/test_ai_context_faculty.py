"""Property test for the faculty Authorized_Context (ai-assistant task 4.7).

Feature: ai-assistant, Property 5: Faculty context is limited to own courses
and matches the reference.

**Validates: Requirements 5.1, 5.2, 5.3, 5.4, 10.3**

The ``db_session`` fixture is rolled back per test, not per Hypothesis example,
so each example runs inside its own SAVEPOINT that is rolled back, and all
generated names, codes and roll numbers are globally unique.
"""
import itertools
import json
from decimal import ROUND_HALF_UP, Decimal

from hypothesis import HealthCheck, given, settings, strategies as st

from app.models.attendance import Attendance
from app.models.course import Course
from app.models.enrollment import Enrollment
from app.models.faculty import Faculty
from app.models.mark import Mark
from app.models.student import Student
from app.models.user import User
from app.services.ai_context import build_faculty_context
from app.services.performance import classify_performance

_uid = itertools.count(1)
_TWO = Decimal("0.01")
_ASSESSMENTS = ["quiz", "assignment", "midterm", "final"]

# Per (course, student) data: attendance statuses, marks as (score, max, published).
_marks = st.lists(
    st.tuples(
        st.integers(min_value=0, max_value=100),
        st.integers(min_value=1, max_value=100),
        st.booleans(),
    ).map(lambda t: (min(t[0], t[1]), t[1], t[2])),
    max_size=4,
)
_attendance = st.lists(st.sampled_from(["present", "absent", "leave"]), max_size=8)
_cell = st.tuples(st.booleans(), _attendance, _marks)  # (enrolled, attendance, marks)

# 2-3 faculty, each with 0-2 courses; pool of 1-4 students; one cell per
# (course, student) pair, drawn generously and consumed in order.
_scenario = st.fixed_dictionaries(
    {
        "courses_per_faculty": st.lists(
            st.integers(min_value=0, max_value=2), min_size=2, max_size=3
        ),
        "n_students": st.integers(min_value=1, max_value=4),
        "cells": st.lists(_cell, min_size=24, max_size=24),
    }
)


def _pct(numerator: Decimal, denominator: Decimal) -> Decimal | None:
    if denominator <= 0:
        return None
    return (numerator * 100 / denominator).quantize(_TWO, rounding=ROUND_HALF_UP)


@settings(
    max_examples=100,
    deadline=None,
    suppress_health_check=list(HealthCheck),
)
@given(data=_scenario)
def test_faculty_context_scope_and_reference(db_session, data):
    # Feature: ai-assistant, Property 5
    nested = db_session.begin_nested()
    try:
        n = next(_uid)

        def add_user(role: str, label: str) -> User:
            user = User(
                email=f"{label}.{n}@example.test",
                password_hash="not-a-real-hash",
                role=role,
                full_name=f"{label.title()} Person{n}",
            )
            db_session.add(user)
            db_session.flush()
            return user

        # Faculty and courses.
        faculty_rows: list[tuple[User, Faculty]] = []
        courses_by_faculty: dict[int, list[Course]] = {}
        for fi, n_courses in enumerate(data["courses_per_faculty"]):
            fuser = add_user("faculty", f"fac{fi}x")
            fac = Faculty(user_id=fuser.id, department="Computer Science")
            db_session.add(fac)
            db_session.flush()
            faculty_rows.append((fuser, fac))
            courses_by_faculty[fac.id] = []
            for ci in range(n_courses):
                course = Course(
                    code=f"C{n}F{fi}K{ci}", title=f"Course {n} {fi} {ci}", faculty_id=fac.id
                )
                db_session.add(course)
                db_session.flush()
                courses_by_faculty[fac.id].append(course)

        # Students.
        students: list[tuple[User, Student]] = []
        for si in range(data["n_students"]):
            suser = add_user("student", f"stu{si}x")
            stu = Student(user_id=suser.id, roll_number=f"R{n}S{si}", program="BSSE")
            db_session.add(stu)
            db_session.flush()
            students.append((suser, stu))

        # Enrollments, attendance, marks; remember the raw data as the reference.
        # ref[course.id][student.id] = (attendance statuses, marks list)
        ref: dict[int, dict[int, tuple[list[str], list[tuple[int, int, bool]]]]] = {}
        cells = iter(data["cells"])
        all_courses = [c for cs in courses_by_faculty.values() for c in cs]
        for course in all_courses:
            ref[course.id] = {}
            for _suser, stu in students:
                enrolled, statuses, marks = next(cells)
                if not enrolled:
                    continue
                db_session.add(Enrollment(student_id=stu.id, course_id=course.id))
                for day, status in enumerate(statuses):
                    db_session.add(
                        Attendance(
                            student_id=stu.id,
                            course_id=course.id,
                            attendance_date=__import__("datetime").date(2030, 1, 1)
                            + __import__("datetime").timedelta(days=day),
                            status=status,
                        )
                    )
                for mi, (score, max_score, published) in enumerate(marks):
                    db_session.add(
                        Mark(
                            student_id=stu.id,
                            course_id=course.id,
                            assessment_type=_ASSESSMENTS[mi],
                            score=Decimal(score),
                            max_score=Decimal(max_score),
                            is_published=published,
                        )
                    )
                ref[course.id][stu.id] = (statuses, marks)
        db_session.flush()

        by_student_id = {stu.id: (suser, stu) for suser, stu in students}

        for fuser, fac in faculty_rows:
            ctx = build_faculty_context(db_session, fuser)
            own = courses_by_faculty[fac.id]

            # Exactly the faculty's own courses.
            assert ctx["role"] == "faculty"
            assert sorted(c["code"] for c in ctx["courses"]) == sorted(c.code for c in own)

            own_ids = {c.id for c in own}
            other_only_names: set[str] = set()
            other_only_rolls: set[str] = set()
            own_enrolled_student_ids = {
                sid for c in own for sid in ref[c.id]
            }
            for c in all_courses:
                if c.id in own_ids:
                    continue
                for sid in ref[c.id]:
                    if sid not in own_enrolled_student_ids:
                        suser, stu = by_student_id[sid]
                        other_only_names.add(suser.full_name)
                        other_only_rolls.add(stu.roll_number)

            for entry in ctx["courses"]:
                course = next(c for c in own if c.code == entry["code"])
                assert entry["title"] == course.title
                expected = ref[course.id]

                # Exactly the enrolled students.
                got_rolls = sorted(s["roll_number"] for s in entry["students"])
                want_rolls = sorted(by_student_id[sid][1].roll_number for sid in expected)
                assert got_rolls == want_rolls

                for s in entry["students"]:
                    stu = next(
                        st_ for _u, st_ in students if st_.roll_number == s["roll_number"]
                    )
                    suser = by_student_id[stu.id][0]
                    statuses, marks = expected[stu.id]
                    assert s["name"] == suser.full_name

                    present = sum(1 for x in statuses if x == "present")
                    att_pct = _pct(Decimal(present), Decimal(len(statuses)))
                    # All marks count for faculty, published or not.
                    marks_pct = _pct(
                        Decimal(sum(m[0] for m in marks)),
                        Decimal(sum(m[1] for m in marks)),
                    )
                    assert s["attendance_percentage"] == (
                        f"{att_pct:.2f}" if att_pct is not None else None
                    )
                    assert s["marks_percentage"] == (
                        f"{marks_pct:.2f}" if marks_pct is not None else None
                    )
                    assert s["status"] == classify_performance(att_pct, marks_pct)

            # Nothing that appears only in other faculty's courses.
            blob = json.dumps(ctx, sort_keys=True)
            for name in other_only_names:
                assert name not in blob
            for roll in other_only_rolls:
                assert f'"{roll}"' not in blob
    finally:
        nested.rollback()
