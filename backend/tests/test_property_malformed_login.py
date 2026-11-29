"""Feature: db-auth, Property 8: Malformed login payloads fail validation without
leaking internals.

**Validates: Requirements 4.7**
"""
from hypothesis import HealthCheck, given, settings, strategies as st

MARKER = "SECRETPW-"
_text = st.characters(blacklist_categories=("Cs",), blacklist_characters="\x00")
secret_pw = st.text(_text, min_size=1, max_size=20).map(lambda s: MARKER + s)
junk = st.one_of(st.integers(), st.booleans(), st.none(), st.lists(st.integers(), max_size=3))


@st.composite
def malformed_payloads(draw):
    pw = draw(secret_pw)
    kind = draw(st.sampled_from(["missing_email", "missing_password", "bad_email_type",
                                 "bad_password_type", "empty", "short_email", "empty_password"]))
    if kind == "missing_email":
        return {"password": pw}
    if kind == "missing_password":
        return {"email": "student.a@example.test"}
    if kind == "bad_email_type":
        return {"email": draw(junk), "password": pw}
    if kind == "bad_password_type":
        return {"email": "student.a@example.test", "password": draw(junk)}
    if kind == "short_email":
        return {"email": "ab", "password": pw}
    if kind == "empty_password":
        return {"email": "student.a@example.test", "password": ""}
    return {}


@settings(max_examples=40, deadline=None, suppress_health_check=list(HealthCheck))
@given(payload=malformed_payloads())
def test_malformed_payload_returns_422_without_leaks(client, payload):
    resp = client.post("/api/v1/auth/login", json=payload)
    assert resp.status_code == 422
    assert "Traceback" not in resp.text
    assert "password_hash" not in resp.text
    assert MARKER not in resp.text  # submitted password is not echoed back
