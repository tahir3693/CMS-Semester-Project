"""Smoke tests for the shared API fixtures (rollback isolation, tokens)."""
from sqlalchemy import func, select

from app.models.user import User


def test_fixture_users_and_token(client, users, auth_headers):
    assert {u.role for u in users.values()} == {"student", "faculty", "hostel_admin"}
    headers = auth_headers(users["student_a"].email)
    assert headers["Authorization"].startswith("Bearer ")


def test_rollback_isolation_first(db_session, users):
    db_session.commit()  # only releases the savepoint
    assert db_session.scalar(select(func.count()).select_from(User)) == 4


def test_rollback_isolation_second(db_session):
    assert db_session.scalar(select(func.count()).select_from(User)) == 0
