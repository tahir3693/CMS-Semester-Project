"""Seed script tests (run against the rollback test session)."""
import sys
from pathlib import Path

from sqlalchemy import func, select

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import seed as seed_module  # noqa: E402
from app.database import Base  # noqa: E402
from app.models import User  # noqa: E402


def _counts(db):
    return {
        name: db.scalar(select(func.count()).select_from(table))
        for name, table in Base.metadata.tables.items()
    }


def test_seed_twice_leaves_counts_unchanged(db_session):
    seed_module.seed(db_session)
    first = _counts(db_session)
    seed_module.seed(db_session)  # must not raise
    assert _counts(db_session) == first
    assert first["users"] == 14  # 1 admin + 2 faculty + 10 students + 1 hostel admin
    assert first["students"] == 10 and first["faculty"] == 2 and first["courses"] == 4


def test_one_demo_account_per_role_and_passwords_are_bcrypt(db_session):
    seed_module.seed(db_session)
    users = db_session.scalars(select(User)).all()
    assert {u.role for u in users} == {"system_admin", "faculty", "student", "hostel_admin"}
    for _, email, password, _ in seed_module.DEMO_ACCOUNTS:
        assert db_session.scalar(select(User).where(User.email == email)) is not None
    for u in users:
        assert u.password_hash.startswith("$2")
        assert len(u.password_hash) == 60


def test_seeded_demo_accounts_can_log_in(db_session, client):
    seed_module.seed(db_session)
    for _, email, password, _ in seed_module.DEMO_ACCOUNTS:
        assert client.post("/api/v1/auth/login", json={"email": email, "password": password}).status_code == 200
    resp = client.post(
        "/api/v1/auth/login",
        json={"email": seed_module.student_email(1), "password": seed_module.STUDENT_PASSWORD},
    )
    assert resp.status_code == 200
