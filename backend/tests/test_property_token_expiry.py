"""Property test for token expiry.

Feature: db-auth, Property 5: Token expiry follows configured minutes
**Validates: Requirements 4.4**
"""
import os
from datetime import datetime, timedelta, timezone

import jwt
from hypothesis import given, settings as h_settings, strategies as st

os.environ.setdefault("DATABASE_URL", "postgresql://u:p@localhost:5432/university_cms_test")
os.environ.setdefault("JWT_SECRET", "test-secret-for-token-expiry")
os.environ.setdefault("GEMINI_API_KEY", "test-key")

from app.core.config import get_settings  # noqa: E402
from app.core.security import JWT_ALGORITHM, create_access_token  # noqa: E402

SECRET = "property-test-secret-0123456789abcdef"

# JWT `exp` is whole seconds, so issue times use second precision.
issue_times = st.datetimes(
    min_value=datetime(2000, 1, 1),
    max_value=datetime(2100, 1, 1),
    timezones=st.just(timezone.utc),
).map(lambda d: d.replace(microsecond=0))


def _exp(token: str) -> int:
    claims = jwt.decode(
        token,
        SECRET,
        algorithms=[JWT_ALGORITHM],
        options={"verify_exp": False},
    )
    return claims["exp"]


# Feature: db-auth, Property 5
@h_settings(max_examples=100, deadline=None)
@given(minutes=st.integers(min_value=1, max_value=10_000_000), issued=issue_times)
def test_token_exp_equals_issue_time_plus_configured_minutes(minutes, issued):
    token = create_access_token("1", "student", expires_minutes=minutes, secret=SECRET, now=issued)
    assert _exp(token) == int((issued + timedelta(minutes=minutes)).timestamp())


# Feature: db-auth, Property 5 (default configured minutes)
@h_settings(max_examples=50, deadline=None)
@given(issued=issue_times)
def test_token_exp_uses_default_configured_minutes(issued):
    default_minutes = get_settings().jwt_expire_minutes
    token = create_access_token("1", "student", secret=SECRET, now=issued)
    assert _exp(token) == int((issued + timedelta(minutes=default_minutes)).timestamp())
