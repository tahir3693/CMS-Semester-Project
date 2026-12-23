"""Shared test fixtures.

``migrated_engine`` runs ``alembic upgrade head`` against a throw-away
``university_cms_test`` database (created and dropped here). Set
``TEST_DATABASE_URL`` to override the derived URL: API tests use that database
and migration tests use a sibling ``<stem>_migrations_test`` database. Tests are skipped when
PostgreSQL is unreachable.
"""
import itertools
import os
from pathlib import Path

import pytest
from alembic import command
from alembic.config import Config
from dotenv import dotenv_values
from sqlalchemy import create_engine, text
from sqlalchemy.engine import make_url
from sqlalchemy.exc import OperationalError

BACKEND_DIR = Path(__file__).resolve().parents[1]
ROOT_ENV = BACKEND_DIR.parent / ".env"
TEST_DB_NAME = "university_cms_test"

def _refuse_remote(url):
    if "neon.tech" in (url.host or ""):
        pytest.skip("Refusing to run tests against Neon")
    return url


def _test_url():
    explicit = os.environ.get("TEST_DATABASE_URL")
    if explicit:
        # The API fixture owns the explicit database for the whole session; the
        # module-scoped migration fixture drops its database on teardown, so it
        # must use a separate sibling database (still named *_test).
        url = make_url(explicit)
        stem = url.database[: -len("_test")] if url.database.endswith("_test") else url.database
        return _refuse_remote(url.set(database=f"{stem}_migrations_test"))
    # Prefer the root .env: other test modules set placeholder DATABASE_URL values
    # in os.environ at import time, which must not be used for real DB connections.
    # DATABASE_URL may point at Neon; tests only ever use the local database.
    env_values = dotenv_values(ROOT_ENV)
    base = env_values.get("DATABASE_URL_LOCAL") or os.environ.get("DATABASE_URL_LOCAL")
    if not base:
        candidate = env_values.get("DATABASE_URL") or os.environ.get("DATABASE_URL")
        if candidate and "neon.tech" not in candidate:
            base = candidate
    if not base:
        pytest.skip("No DATABASE_URL (or TEST_DATABASE_URL) configured for migration tests")
    return _refuse_remote(make_url(base).set(database=TEST_DB_NAME))


@pytest.fixture(scope="module")
def migrated_engine():
    url = _test_url()
    if not url.database.endswith("_test"):
        pytest.skip("Refusing to run migrations on a database not named *_test")
    admin = create_engine(url.set(database="postgres"), isolation_level="AUTOCOMMIT")
    try:
        with admin.connect() as conn:
            conn.execute(text(f'DROP DATABASE IF EXISTS "{url.database}" WITH (FORCE)'))
            conn.execute(text(f'CREATE DATABASE "{url.database}"'))
    except OperationalError as exc:
        admin.dispose()
        pytest.skip(f"PostgreSQL is unreachable or not permitted: {exc.orig}")

    from app.core import config

    saved = os.environ.get("DATABASE_URL")
    os.environ["DATABASE_URL"] = url.render_as_string(hide_password=False)
    config.get_settings.cache_clear()
    engine = None
    try:
        cfg = Config(str(BACKEND_DIR / "alembic.ini"))
        command.upgrade(cfg, "head")
        engine = create_engine(url)
        yield engine
    finally:
        if engine is not None:
            engine.dispose()
        if saved is None:
            os.environ.pop("DATABASE_URL", None)
        else:
            os.environ["DATABASE_URL"] = saved
        config.get_settings.cache_clear()
        try:
            with admin.connect() as conn:
                conn.execute(text(f'DROP DATABASE IF EXISTS "{url.database}" WITH (FORCE)'))
        finally:
            admin.dispose()


# ---------------------------------------------------------------------------
# API test fixtures: DB session with per-test rollback, TestClient, fictional
# users and a bearer-token helper.
# ---------------------------------------------------------------------------
API_TEST_DB_NAME = "university_cms_api_test"
TEST_PASSWORD = "Passw0rd!demo"

# (key, email, role, full_name)
_FIXTURE_USERS = {
    "student_a": ("student.a@example.test", "student", "Aisha Khan"),
    "student_b": ("student.b@example.test", "student", "Bilal Ahmed"),
    "faculty": ("faculty.a@example.test", "faculty", "Dr. Sana Malik"),
    "hostel_admin": ("hostel.admin@example.test", "hostel_admin", "Hamza Warden"),
}


def _api_test_url():
    explicit = os.environ.get("TEST_DATABASE_URL")
    if explicit:
        return _refuse_remote(make_url(explicit))
    # DATABASE_URL may point at Neon; tests only ever use the local database.
    env_values = dotenv_values(ROOT_ENV)
    base = env_values.get("DATABASE_URL_LOCAL") or os.environ.get("DATABASE_URL_LOCAL")
    if not base:
        candidate = env_values.get("DATABASE_URL") or os.environ.get("DATABASE_URL")
        if candidate and "neon.tech" not in candidate:
            base = candidate
    if not base:
        pytest.skip("No DATABASE_URL (or TEST_DATABASE_URL) configured for API tests")
    return make_url(base).set(database=API_TEST_DB_NAME)


@pytest.fixture(scope="session")
def api_engine():
    """Session-wide migrated PostgreSQL test database (skips if unreachable)."""
    url = _api_test_url()
    if not url.database.endswith("_test"):
        pytest.skip("Refusing to run API tests on a database not named *_test")
    admin = create_engine(url.set(database="postgres"), isolation_level="AUTOCOMMIT")
    try:
        with admin.connect() as conn:
            conn.execute(text(f'DROP DATABASE IF EXISTS "{url.database}" WITH (FORCE)'))
            conn.execute(text(f'CREATE DATABASE "{url.database}"'))
    except OperationalError as exc:
        admin.dispose()
        pytest.skip(f"PostgreSQL is unreachable or not permitted: {exc.orig}")

    from app.core import config

    saved = os.environ.get("DATABASE_URL")
    os.environ["DATABASE_URL"] = url.render_as_string(hide_password=False)
    config.get_settings.cache_clear()
    engine = None
    try:
        command.upgrade(Config(str(BACKEND_DIR / "alembic.ini")), "head")
        engine = create_engine(url)
        yield engine
    finally:
        if engine is not None:
            engine.dispose()
        if saved is None:
            os.environ.pop("DATABASE_URL", None)
        else:
            os.environ["DATABASE_URL"] = saved
        config.get_settings.cache_clear()
        try:
            with admin.connect() as conn:
                conn.execute(text(f'DROP DATABASE IF EXISTS "{url.database}" WITH (FORCE)'))
        finally:
            admin.dispose()


@pytest.fixture
def db_session(api_engine):
    """Session inside an outer transaction that is rolled back after each test.

    ``commit()`` calls in app code only release a SAVEPOINT, so nothing persists.
    """
    from sqlalchemy.orm import Session

    connection = api_engine.connect()
    outer = connection.begin()
    session = Session(
        bind=connection,
        autoflush=False,
        expire_on_commit=False,
        join_transaction_mode="create_savepoint",
    )
    try:
        yield session
    finally:
        session.close()
        outer.rollback()
        connection.close()


@pytest.fixture
def client(db_session):
    """httpx-based TestClient with ``get_db`` overridden to the rollback session."""
    from fastapi.testclient import TestClient

    from app.database import get_db
    from app.main import app

    def _override_get_db():
        yield db_session

    app.dependency_overrides[get_db] = _override_get_db
    try:
        with TestClient(app) as test_client:
            yield test_client
    finally:
        app.dependency_overrides.pop(get_db, None)


_extra_student_counter = itertools.count(1)


def make_extra_student(db):
    """Create one more fictional student (user + student row) and return the Student.

    Needed because only one pending/approved hostel application may exist per student.
    """
    from app.models.student import Student
    from app.models.user import User

    n = next(_extra_student_counter)
    user = User(
        email=f"extra.student.{n}@example.test",
        password_hash="not-a-real-hash",
        role="student",
        full_name=f"Extra Student {n}",
    )
    db.add(user)
    db.flush()
    student = Student(user_id=user.id, roll_number=f"EXTRA-{n:05d}", program="BSSE")
    db.add(student)
    db.flush()
    return student


@pytest.fixture
def users(db_session):
    """Fictional users: student_a, student_b, faculty, hostel_admin.

    Returns ``{key: User}``; student users carry ``.student`` and the faculty
    user ``.faculty_row`` attributes pointing to the linked rows.
    """
    from app.core.security import hash_password
    from app.models.faculty import Faculty
    from app.models.student import Student
    from app.models.user import User

    pw_hash = hash_password(TEST_PASSWORD)
    result = {}
    for key, (email, role, name) in _FIXTURE_USERS.items():
        user = User(email=email, password_hash=pw_hash, role=role, full_name=name)
        db_session.add(user)
        result[key] = user
    db_session.flush()

    result["student_a"].student = Student(
        user_id=result["student_a"].id, roll_number="TEST-001", program="BSSE"
    )
    result["student_b"].student = Student(
        user_id=result["student_b"].id, roll_number="TEST-002", program="BSSE"
    )
    result["faculty"].faculty_row = Faculty(
        user_id=result["faculty"].id, department="Computer Science"
    )
    db_session.add_all(
        [result["student_a"].student, result["student_b"].student, result["faculty"].faculty_row]
    )
    db_session.flush()
    return result


class FakeGeminiClient:
    """Test double for ``GeminiClient``: records every call, never hits the network.

    ``reply`` is returned from ``generate``; if ``error`` is set it is raised instead.
    """

    def __init__(self, reply="Fake assistant reply.", error=None):
        self.reply = reply
        self.error = error
        self.calls = []  # list of dicts: system_prompt, context_json, question

    def generate(self, system_prompt, context_json, question):
        self.calls.append(
            {"system_prompt": system_prompt, "context_json": context_json, "question": question}
        )
        if self.error is not None:
            raise self.error
        return self.reply


@pytest.fixture
def fake_gemini(client):
    """Override ``get_gemini_client`` with a ``FakeGeminiClient`` and return it.

    Tweak ``fake_gemini.reply`` / ``fake_gemini.error`` inside a test as needed.
    """
    from app.ai.assistant import get_gemini_client
    from app.main import app

    fake = FakeGeminiClient()
    app.dependency_overrides[get_gemini_client] = lambda: fake
    try:
        yield fake
    finally:
        app.dependency_overrides.pop(get_gemini_client, None)


@pytest.fixture
def get_token(client):
    """Helper: ``get_token(email, password=TEST_PASSWORD)`` -> JWT via the login endpoint."""

    def _get_token(email, password=TEST_PASSWORD):
        resp = client.post("/api/v1/auth/login", json={"email": email, "password": password})
        assert resp.status_code == 200, resp.text
        return resp.json()["access_token"]

    return _get_token


@pytest.fixture
def auth_headers(get_token):
    """Helper: ``auth_headers(email)`` -> ``{"Authorization": "Bearer <token>"}``."""

    def _auth_headers(email, password=TEST_PASSWORD):
        return {"Authorization": f"Bearer {get_token(email, password)}"}

    return _auth_headers
