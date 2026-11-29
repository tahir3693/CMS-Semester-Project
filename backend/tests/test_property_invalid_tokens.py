"""Feature: db-auth, Property 9: Missing or invalid tokens are rejected.

**Validates: Requirements 5.2**
"""
import string
from datetime import datetime, timedelta, timezone

from hypothesis import HealthCheck, given, settings, strategies as st

from app.core.security import create_access_token

PROTECTED = ["/api/v1/students/me", "/api/v1/faculty/me", "/api/v1/hostel/me"]
_header_text = st.text(
    string.ascii_letters + string.digits + "-._~+/=", min_size=0, max_size=80
)


@settings(max_examples=40, deadline=None, suppress_health_check=list(HealthCheck))
@given(path=st.sampled_from(PROTECTED), token=_header_text)
def test_random_bearer_tokens_rejected(client, path, token):
    assert client.get(path, headers={"Authorization": f"Bearer {token}"}).status_code == 401


@settings(max_examples=20, deadline=None, suppress_health_check=list(HealthCheck))
@given(path=st.sampled_from(PROTECTED), scheme=st.sampled_from(["Basic", "Token", "bearer2", ""]),
       value=_header_text)
def test_non_bearer_or_missing_headers_rejected(client, path, scheme, value):
    headers = {"Authorization": f"{scheme} {value}".strip()} if (scheme or value) else {}
    assert client.get(path, headers=headers).status_code == 401


@settings(max_examples=20, deadline=None, suppress_health_check=list(HealthCheck))
@given(
    path=st.sampled_from(PROTECTED),
    role=st.sampled_from(["student", "faculty", "hostel_admin"]),
    secret=st.text(string.ascii_letters, min_size=8, max_size=40).filter(
        lambda s: s != "x"
    ),
)
def test_wrong_signature_expired_and_unknown_user_rejected(client, users, path, role, secret):
    now = datetime.now(timezone.utc)
    valid_id = users["student_a"].id
    bad_tokens = [
        # signed with a different secret (prefix guarantees it differs from the app secret)
        create_access_token(valid_id, role, secret="not-the-app-secret-" + secret),
        # expired
        create_access_token(valid_id, role, now=now - timedelta(days=1), expires_minutes=1),
        # valid signature but the user does not exist
        create_access_token(2_000_000_000, role),
    ]
    for token in bad_tokens:
        resp = client.get(path, headers={"Authorization": f"Bearer {token}"})
        assert resp.status_code == 401
