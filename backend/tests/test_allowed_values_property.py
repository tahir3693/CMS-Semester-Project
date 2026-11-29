"""Property test for allowed-value (CHECK constrained) columns.

Feature: db-auth, Property 1: Allowed-value columns accept only their enumerated set

**Validates: Requirements 1.7, 1.8**

Each example is inserted inside a SAVEPOINT that is always rolled back, and
the outer transaction is rolled back at the end, so nothing persists.
Skipped when PostgreSQL is unreachable (see conftest.migrated_engine).
"""
import pytest
from hypothesis import HealthCheck, given, settings, strategies as st
from sqlalchemy import text
from sqlalchemy.exc import DBAPIError

# column -> (insert SQL taking :v, allowed values)
COLUMNS = {
    "users.role": (
        "INSERT INTO users (email, password_hash, role, full_name) "
        "VALUES ('p1@x.test', 'h', :v, 'P')",
        ["student", "faculty", "hostel_admin", "system_admin"],
    ),
    "attendance.status": (
        "INSERT INTO attendance (student_id, course_id, attendance_date, status) "
        "VALUES (:student, :course, '2025-01-01', :v)",
        ["present", "absent", "leave"],
    ),
    "hostel_applications.status": (
        "INSERT INTO hostel_applications (student_id, status) VALUES (:student, :v)",
        ["pending", "approved", "rejected"],
    ),
    "complaints.status": (
        "INSERT INTO complaints (student_id, status, description) "
        "VALUES (:student, :v, 'd')",
        ["open", "in_progress", "resolved"],
    ),
}

ALL_ALLOWED = sorted({v for _, vals in COLUMNS.values() for v in vals})


def _near_miss(value: str) -> st.SearchStrategy[str]:
    return st.one_of(
        st.just(value.upper()),
        st.just(value.title()),
        st.just(" " + value),
        st.just(value + " "),
        st.just(value + "\n"),
        st.just(value[:-1]),
        st.just(value.replace("_", " ")),
        st.just(value + "x"),
    )


# Postgres text cannot hold NUL; surrogates cannot be encoded to UTF-8.
_text = st.text(
    alphabet=st.characters(blacklist_categories=("Cs",), blacklist_characters="\x00"),
    max_size=30,
)
VALUES = st.one_of(
    _text,
    st.sampled_from(ALL_ALLOWED),
    st.sampled_from(ALL_ALLOWED).flatmap(_near_miss),
)


def _one(conn, sql, **params):
    return conn.execute(text(sql), params).scalar_one()


@pytest.fixture(scope="module")
def parents(migrated_engine):
    """Outer transaction holding the parent rows; rolled back at module end."""
    connection = migrated_engine.connect()
    trans = connection.begin()
    try:
        fac_user = _one(connection, "INSERT INTO users (email, password_hash, role, full_name) "
                                    "VALUES ('f@x.test', 'h', 'faculty', 'F') RETURNING id")
        stu_user = _one(connection, "INSERT INTO users (email, password_hash, role, full_name) "
                                    "VALUES ('s@x.test', 'h', 'student', 'S') RETURNING id")
        fac = _one(connection, "INSERT INTO faculty (user_id, department) "
                               "VALUES (:u, 'CS') RETURNING id", u=fac_user)
        course = _one(connection, "INSERT INTO courses (code, title, faculty_id) "
                                  "VALUES ('CS101', 'Intro', :f) RETURNING id", f=fac)
        student = _one(connection, "INSERT INTO students (user_id, roll_number, program) "
                                   "VALUES (:u, 'R1', 'BSSE') RETURNING id", u=stu_user)
        yield connection, {"student": student, "course": course}
    finally:
        trans.rollback()
        connection.close()


@pytest.mark.parametrize("column", list(COLUMNS))
@settings(
    max_examples=100,
    deadline=None,
    suppress_health_check=[HealthCheck.function_scoped_fixture],
)
@given(value=VALUES)
def test_allowed_value_columns_accept_only_enumerated_set(parents, column, value):
    connection, ids = parents
    sql, allowed = COLUMNS[column]
    params = {"v": value}
    if ":student" in sql:
        params["student"] = ids["student"]
    if ":course" in sql:
        params["course"] = ids["course"]

    savepoint = connection.begin_nested()
    try:
        try:
            connection.execute(text(sql), params)
            accepted = True
        except DBAPIError:  # CheckViolation (IntegrityError) or value too long (DataError)
            accepted = False
    finally:
        savepoint.rollback()

    assert accepted == (value in allowed), f"{column}: {value!r}"
