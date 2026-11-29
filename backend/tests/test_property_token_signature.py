"""Feature: db-auth, Property 6: Token signature is secret-bound.

**Validates: Requirements 4.5**
"""
import os

os.environ.setdefault("DATABASE_URL", "postgresql+psycopg2://u:p@localhost:5432/unused")
os.environ.setdefault("JWT_SECRET", "test-secret-for-property-tests-0123456789")

import jwt
from hypothesis import given, settings, strategies as st

from app.core.security import create_access_token, decode_access_token

secrets_st = st.text(
    alphabet=st.characters(min_codepoint=33, max_codepoint=126), min_size=32, max_size=64
)
roles_st = st.sampled_from(["student", "faculty", "hostel_admin", "system_admin"])


# Feature: db-auth, Property 6
@settings(max_examples=100, deadline=None)
@given(
    subject=st.integers(min_value=1, max_value=10**9),
    role=roles_st,
    secret=secrets_st,
    other=secrets_st,
)
def test_token_signature_is_secret_bound(subject, role, secret, other):
    token = create_access_token(subject, role, secret=secret)

    claims = decode_access_token(token, secret=secret)
    assert claims["sub"] == str(subject)
    assert claims["role"] == role

    if other != secret:
        try:
            decode_access_token(token, secret=other)
        except jwt.InvalidSignatureError:
            pass
        else:
            raise AssertionError("token decoded with a different secret")
