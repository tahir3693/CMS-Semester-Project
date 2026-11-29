"""Feature: db-auth, Property 7: Password hash never appears in output.

**Validates: Requirements 4.6**
"""
from hypothesis import HealthCheck, given, settings, strategies as st

TEST_PASSWORD = "Passw0rd!demo"  # must match tests/conftest.py

ENDPOINT_BY_KEY = {
    "student_a": "/api/v1/students/me",
    "student_b": "/api/v1/students/me",
    "faculty": "/api/v1/faculty/me",
    "hostel_admin": "/api/v1/hostel/me",
}


@settings(max_examples=20, deadline=None, suppress_health_check=list(HealthCheck))
@given(key=st.sampled_from(sorted(ENDPOINT_BY_KEY)))
def test_hash_absent_from_login_and_profile_responses(client, users, key):
    user = users[key]
    login = client.post(
        "/api/v1/auth/login", json={"email": user.email, "password": TEST_PASSWORD}
    )
    assert login.status_code == 200
    profile = client.get(
        ENDPOINT_BY_KEY[key],
        headers={"Authorization": f"Bearer {login.json()['access_token']}"},
    )
    assert profile.status_code == 200
    for resp in (login, profile):
        assert user.password_hash not in resp.text
        assert "password_hash" not in resp.text
        assert "password" not in resp.json()


@settings(max_examples=10, deadline=None, suppress_health_check=list(HealthCheck))
@given(key=st.sampled_from(sorted(ENDPOINT_BY_KEY)))
def test_hash_absent_from_failed_login_response(client, users, key):
    resp = client.post(
        "/api/v1/auth/login", json={"email": users[key].email, "password": "wrong-pw"}
    )
    assert resp.status_code == 401
    assert users[key].password_hash not in resp.text
    assert "password_hash" not in resp.text
