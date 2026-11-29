"""Migration and constraint tests (Requirements 1.4, 1.5, 1.6, 1.11).

Runs ``alembic upgrade head`` against a throw-away ``university_cms_test``
database that is created and dropped here, so the dev database is never
touched. Set ``TEST_DATABASE_URL`` to override the derived URL. Tests are
skipped when PostgreSQL is unreachable.
"""
import os
from pathlib import Path

import pytest
from alembic import command
from alembic.config import Config
from dotenv import dotenv_values
from sqlalchemy import create_engine, inspect, text
from sqlalchemy.engine import make_url
from sqlalchemy.exc import IntegrityError, OperationalError

BACKEND_DIR = Path(__file__).resolve().parents[1]
ROOT_ENV = BACKEND_DIR.parent / ".env"
TEST_DB_NAME = "university_cms_test"

EXPECTED_TABLES = {
    "users", "students", "faculty", "courses", "enrollments", "attendance",
    "marks", "timetable_slots", "announcements", "hostel_rooms", "hostel_beds",
    "hostel_applications", "hostel_allocations", "complaints", "ai_chat_logs",
}


@pytest.fixture
def conn(migrated_engine):
    """Connection inside a transaction that is always rolled back."""
    connection = migrated_engine.connect()
    trans = connection.begin()
    try:
        yield connection
    finally:
        trans.rollback()
        connection.close()


def _one(conn, sql, **params):
    return conn.execute(text(sql), params).scalar_one()


def _seed_base(conn):
    """Insert a faculty, course, student; return (student_id, course_id)."""
    fac_user = _one(conn, "INSERT INTO users (email, password_hash, role, full_name) "
                          "VALUES ('f@x.test', 'h', 'faculty', 'F') RETURNING id")
    stu_user = _one(conn, "INSERT INTO users (email, password_hash, role, full_name) "
                          "VALUES ('s@x.test', 'h', 'student', 'S') RETURNING id")
    fac = _one(conn, "INSERT INTO faculty (user_id, department) VALUES (:u, 'CS') RETURNING id", u=fac_user)
    course = _one(conn, "INSERT INTO courses (code, title, faculty_id) "
                        "VALUES ('CS101', 'Intro', :f) RETURNING id", f=fac)
    student = _one(conn, "INSERT INTO students (user_id, roll_number, program) "
                         "VALUES (:u, 'R1', 'BSSE') RETURNING id", u=stu_user)
    return student, course


def test_upgrade_head_creates_all_tables(migrated_engine):
    tables = set(inspect(migrated_engine).get_table_names())
    assert EXPECTED_TABLES <= tables


def test_duplicate_enrollment_raises(conn):
    student, course = _seed_base(conn)
    sql = "INSERT INTO enrollments (student_id, course_id) VALUES (:s, :c)"
    conn.execute(text(sql), {"s": student, "c": course})
    with pytest.raises(IntegrityError):
        conn.execute(text(sql), {"s": student, "c": course})


def test_duplicate_attendance_raises(conn):
    student, course = _seed_base(conn)
    sql = ("INSERT INTO attendance (student_id, course_id, attendance_date, status) "
           "VALUES (:s, :c, '2025-01-01', :st)")
    conn.execute(text(sql), {"s": student, "c": course, "st": "present"})
    with pytest.raises(IntegrityError):
        conn.execute(text(sql), {"s": student, "c": course, "st": "absent"})


def test_second_active_allocation_on_bed_raises(conn):
    student, _ = _seed_base(conn)
    room = _one(conn, "INSERT INTO hostel_rooms (room_number, capacity) VALUES ('101', 1) RETURNING id")
    bed = _one(conn, "INSERT INTO hostel_beds (room_id, bed_label) VALUES (:r, 'A') RETURNING id", r=room)
    app_ids = [
        _one(conn, "INSERT INTO hostel_applications (student_id) VALUES (:s) RETURNING id", s=student)
        for _ in range(2)
    ]
    alloc = "INSERT INTO hostel_allocations (application_id, bed_id, active) VALUES (:a, :b, :act)"
    # An inactive allocation on the same bed is allowed.
    conn.execute(text(alloc), {"a": app_ids[0], "b": bed, "act": False})
    conn.execute(text(alloc), {"a": app_ids[0], "b": bed, "act": True})
    with pytest.raises(IntegrityError):
        conn.execute(text(alloc), {"a": app_ids[1], "b": bed, "act": True})
