"""Seed demo-gap checks: the seeded data must support every demo step.

Validates: Requirements 7.1, 7.3, 7.4, 7.5, 7.6, 7.7
"""
import sys
from collections import defaultdict
from pathlib import Path

import pytest
from hypothesis import HealthCheck, given, settings, strategies as st
from sqlalchemy import func, select

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import seed as seed_module  # noqa: E402
from app.database import Base  # noqa: E402
from app.models import (  # noqa: E402
    Announcement, Attendance, Complaint, Course, Enrollment, Faculty,
    HostelAllocation, HostelApplication, HostelBed, HostelRoom, Mark, Student,
    TimetableSlot, User,
)
from app.services.attendance import summarize  # noqa: E402

REQUIRED_TABLES = [
    User, Student, Faculty, Course, Enrollment, Attendance, Mark, TimetableSlot,
    Announcement, HostelRoom, HostelBed, HostelApplication, HostelAllocation, Complaint,
]
ALL_ROLES = {"student", "faculty", "hostel_admin", "system_admin"}


@pytest.fixture
def seeded(db_session):
    seed_module.seed(db_session)
    return db_session


def test_student_without_hostel_application_exists(seeded):
    applied = set(seeded.scalars(select(HostelApplication.student_id)))
    without = [s for s in seeded.scalars(select(Student)) if s.id not in applied]
    assert without
    applicant = seeded.scalar(select(User).where(User.email == seed_module.DEMO_APPLICANT_EMAIL))
    assert applicant is not None
    applicant_student = seeded.scalar(select(Student).where(Student.user_id == applicant.id))
    assert applicant_student.id not in applied


def test_vacant_bed_exists(seeded):
    occupied = set(seeded.scalars(select(HostelAllocation.bed_id).where(HostelAllocation.active)))
    vacant = [
        b for b in seeded.scalars(select(HostelBed))
        if not b.is_unavailable and b.id not in occupied
    ]
    assert vacant


def test_student_below_75_percent_in_some_course(seeded):
    rows = defaultdict(list)
    for att in seeded.scalars(select(Attendance)):
        rows[(att.student_id, att.course_id)].append(att)
    low = [key for key, items in rows.items() if summarize(items).percentage < 75]
    assert low


def test_course_with_unpublished_marks_exists(seeded):
    course_ids = set(seeded.scalars(select(Mark.course_id).where(Mark.is_published.is_(False))))
    assert course_ids


@pytest.mark.parametrize("model", REQUIRED_TABLES, ids=lambda m: m.__tablename__)
def test_required_table_is_not_empty(seeded, model):
    assert seeded.scalar(select(model).limit(1)) is not None


def test_all_four_roles_present(seeded):
    assert set(seeded.scalars(select(User.role))) >= ALL_ROLES

def _row_counts(db):
    return {
        table.name: db.scalar(select(func.count()).select_from(table))
        for table in Base.metadata.sorted_tables
    }


# Feature: final-polish, Property 8
@settings(
    max_examples=3,
    deadline=None,
    suppress_health_check=[HealthCheck.function_scoped_fixture],
)
@given(n=st.integers(min_value=1, max_value=2))
def test_property_seeding_is_idempotent(db_session, n):
    """Property 8: Seeding is idempotent.

    **Validates: Requirements 7.2, 7.8**
    """
    nested = db_session.begin_nested()
    try:
        seed_module.seed(db_session)
        first = _row_counts(db_session)
        for _ in range(n):
            seed_module.seed(db_session)
            assert _row_counts(db_session) == first
        emails = list(db_session.scalars(select(User.email)))
        assert emails
        assert all(e.endswith("@cms.example.test") for e in emails)
    finally:
        nested.rollback()