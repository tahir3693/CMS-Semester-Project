"""Feature: db-auth, Property 4: Invalid login is rejected uniformly.

**Validates: Requirements 4.2**
"""
from hypothesis import HealthCheck, given, settings, strategies as st

TEST_PASSWORD = "Passw0rd!demo"  # must match tests/conftest.py

# No NUL (rejected by PostgreSQL) and no lone surrogates (not UTF-8 encodable).
_text = st.characters(blacklist_categories=("Cs",), blacklist_characters="\x00")
passwords = st.text(_text, min_size=1, max_size=40).filter(lambda p: p != TEST_PASSWORD)
emails = st.text(_text, min_size=3, max_size=40)


@settings(max_examples=15, deadline=None, suppress_health_check=list(HealthCheck))
@given(email=emails, password=passwords)
def test_unknown_email_rejected_uniformly(client, users, email, password):
    resp = client.post("/api/v1/auth/login", json={"email": email, "password": password})
    assert resp.status_code == 401
    assert resp.json() == {"detail": "Invalid email or password"}


@settings(max_examples=15, deadline=None, suppress_health_check=list(HealthCheck))
@given(
    key=st.sampled_from(["student_a", "student_b", "faculty", "hostel_admin"]),
    password=passwords,
)
def test_wrong_password_rejected_same_as_unknown_email(client, users, key, password):
    resp = client.post(
        "/api/v1/auth/login", json={"email": users[key].email, "password": password}
    )
    assert resp.status_code == 401
    assert resp.json() == {"detail": "Invalid email or password"}
