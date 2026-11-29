"""Feature: db-auth, Property 3: Login issues a token whose role matches the user.

**Validates: Requirements 4.1**
"""
from hypothesis import HealthCheck, given, settings, strategies as st

from app.core.security import decode_access_token

TEST_PASSWORD = "Passw0rd!demo"  # must match tests/conftest.py


@settings(max_examples=20, deadline=None, suppress_health_check=list(HealthCheck))
@given(key=st.sampled_from(["student_a", "student_b", "faculty", "hostel_admin"]))
def test_login_token_role_matches_user(client, users, key):
    user = users[key]
    resp = client.post(
        "/api/v1/auth/login", json={"email": user.email, "password": TEST_PASSWORD}
    )
    assert resp.status_code == 200
    body = resp.json()
    assert body["role"] == user.role
    claims = decode_access_token(body["access_token"])
    assert claims["role"] == user.role
    assert claims["sub"] == str(user.id)
