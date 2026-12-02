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
        _one(conn, "INSERT INTO hostel_applications (student_id, status) VALUES (:s, :st) RETURNING id",
             s=student, st=status)
        for status in ("approved", "rejected")
    ]
    alloc = "INSERT INTO hostel_allocations (application_id, bed_id, active) VALUES (:a, :b, :act)"
    # An inactive allocation on the same bed is allowed.
    conn.execute(text(alloc), {"a": app_ids[0], "b": bed, "act": False})
    conn.execute(text(alloc), {"a": app_ids[0], "b": bed, "act": True})
    with pytest.raises(IntegrityError):
        conn.execute(text(alloc), {"a": app_ids[1], "b": bed, "act": True})


# ---------------------------------------------------------------------------
# Revision 0002: marks.is_published / marks.published_at /
# hostel_applications.rejection_reason (Requirements 1.4, 1.5, 1.7, 18.10)
# ---------------------------------------------------------------------------
NEW_COLUMNS = {
    "marks": {"is_published", "published_at"},
    "hostel_applications": {"rejection_reason"},
}


REV_0003_COLUMNS = {
    "students": {"phone", "address"},
    "hostel_applications": {"preferred_room_type", "special_requirements"},
    "complaints": {"created_at"},
}
ACTIVE_INDEX = "uq_hostel_applications_active_student_id"
ROOM_TYPE_CK = "ck_hostel_applications_preferred_room_type"


def _columns(engine, table):
    return {c["name"] for c in inspect(engine).get_columns(table)}


def test_revision_0002_upgrade_and_downgrade(migrated_engine):
    cfg = Config(str(BACKEND_DIR / "alembic.ini"))

    # Upgrade (head) adds exactly the new columns.
    before_marks = _columns(migrated_engine, "marks")
    before_apps = _columns(migrated_engine, "hostel_applications")
    before_students = _columns(migrated_engine, "students")
    before_complaints = _columns(migrated_engine, "complaints")
    for table, cols in NEW_COLUMNS.items():
        assert cols <= _columns(migrated_engine, table)

    try:
        # Downgrade removes only those columns.
        command.downgrade(cfg, "0001")
        after_marks = _columns(migrated_engine, "marks")
        after_apps = _columns(migrated_engine, "hostel_applications")
        assert after_marks == before_marks - NEW_COLUMNS["marks"]
        assert after_apps == (
            before_apps - NEW_COLUMNS["hostel_applications"] - REV_0003_COLUMNS["hostel_applications"]
        )
        assert _columns(migrated_engine, "students") == before_students - REV_0003_COLUMNS["students"]
        assert _columns(migrated_engine, "complaints") == before_complaints - REV_0003_COLUMNS["complaints"]
        assert EXPECTED_TABLES <= set(inspect(migrated_engine).get_table_names())

        # Existing rows created at 0001 get is_published = false on upgrade.
        with migrated_engine.begin() as c:
            student, course = _seed_base(c)
            c.execute(
                text("INSERT INTO marks (student_id, course_id, assessment_type, score, max_score) "
                     "VALUES (:s, :c, 'quiz', 8, 10)"),
                {"s": student, "c": course},
            )
        command.upgrade(cfg, "0002")
        assert _columns(migrated_engine, "marks") == before_marks
        with migrated_engine.connect() as c:
            row = c.execute(text("SELECT is_published, published_at FROM marks")).one()
        assert row.is_published is False
        assert row.published_at is None
    finally:
        command.upgrade(cfg, "head")
        with migrated_engine.begin() as c:
            c.execute(text("DELETE FROM marks"))
            c.execute(text("DELETE FROM courses"))
            c.execute(text("DELETE FROM students"))
            c.execute(text("DELETE FROM faculty"))
            c.execute(text("DELETE FROM users"))


# ---------------------------------------------------------------------------
# Revision 0003: student portal columns, constraint and partial unique index
# (Requirements 1.6, 1.7, 19.12)
# ---------------------------------------------------------------------------
def _index_names(engine, table):
    return {i["name"] for i in inspect(engine).get_indexes(table)}


def _check_names(engine, table):
    return {c["name"] for c in inspect(engine).get_check_constraints(table)}


def test_revision_0003_upgrade_adds_objects(migrated_engine):
    for table, cols in REV_0003_COLUMNS.items():
        assert cols <= _columns(migrated_engine, table)
    assert ROOM_TYPE_CK in _check_names(migrated_engine, "hostel_applications")
    indexes = {i["name"]: i for i in inspect(migrated_engine).get_indexes("hostel_applications")}
    assert indexes[ACTIVE_INDEX]["unique"]
    assert indexes[ACTIVE_INDEX]["column_names"] == ["student_id"]
    with migrated_engine.connect() as c:
        indexdef = c.execute(
            text("SELECT indexdef FROM pg_indexes WHERE indexname = :n"), {"n": ACTIVE_INDEX}
        ).scalar_one()
    assert "pending" in indexdef and "approved" in indexdef
    assert "rejected" not in indexdef


def test_revision_0003_backfill_and_downgrade(migrated_engine):
    cfg = Config(str(BACKEND_DIR / "alembic.ini"))
    snapshot = {t: _columns(migrated_engine, t) for t in REV_0003_COLUMNS}
    app_indexes = _index_names(migrated_engine, "hostel_applications")
    app_checks = _check_names(migrated_engine, "hostel_applications")
    try:
        command.downgrade(cfg, "0002")
        # Downgrade removes only the objects added by 0003.
        for table, cols in REV_0003_COLUMNS.items():
            assert _columns(migrated_engine, table) == snapshot[table] - cols
        assert _index_names(migrated_engine, "hostel_applications") == app_indexes - {ACTIVE_INDEX}
        assert _check_names(migrated_engine, "hostel_applications") == app_checks - {ROOM_TYPE_CK}
        assert EXPECTED_TABLES <= set(inspect(migrated_engine).get_table_names())

        # Rows that exist before 0003 are backfilled on upgrade.
        with migrated_engine.begin() as c:
            student, _ = _seed_base(c)
            c.execute(text("INSERT INTO hostel_applications (student_id) VALUES (:s)"), {"s": student})
            c.execute(
                text("INSERT INTO complaints (student_id, description) VALUES (:s, 'd')"),
                {"s": student},
            )
        command.upgrade(cfg, "0003")
        with migrated_engine.connect() as c:
            room_type = c.execute(text("SELECT preferred_room_type FROM hostel_applications")).scalar_one()
            created_at = c.execute(text("SELECT created_at FROM complaints")).scalar_one()
        assert room_type == "double"
        assert created_at is not None
        for table, cols in REV_0003_COLUMNS.items():
            assert _columns(migrated_engine, table) == snapshot[table]
        assert _index_names(migrated_engine, "hostel_applications") == app_indexes
        assert _check_names(migrated_engine, "hostel_applications") == app_checks
    finally:
        command.upgrade(cfg, "head")
        with migrated_engine.begin() as c:
            c.execute(text("DELETE FROM complaints"))
            c.execute(text("DELETE FROM hostel_applications"))
            c.execute(text("DELETE FROM courses"))
            c.execute(text("DELETE FROM students"))
            c.execute(text("DELETE FROM faculty"))
            c.execute(text("DELETE FROM users"))
