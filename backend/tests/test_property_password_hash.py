"""Feature: db-auth, Property 2: Password hashing round trip.

**Validates: Requirements 3.3, 4.3**
"""
from hypothesis import assume, given, settings, strategies as st

from app.core.security import hash_password, verify_password

_passwords = st.text(
    alphabet=st.characters(blacklist_characters="\x00", blacklist_categories=("Cs",)),
    min_size=1,
    max_size=40,
)


def _effective(pw: str) -> bytes:
    # security.py only uses the first 72 bytes of the UTF-8 encoding.
    return pw.encode("utf-8")[:72]


# Feature: db-auth, Property 2
@settings(max_examples=100, deadline=None)
@given(pw=_passwords, other=_passwords)
def test_password_hash_round_trip(pw, other):
    assume(_effective(pw) != _effective(other))

    hashed = hash_password(pw)

    assert hashed != pw
    assert verify_password(pw, hashed) is True
    assert verify_password(other, hashed) is False
