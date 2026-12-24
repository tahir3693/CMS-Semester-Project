"""CORS configuration tests (final-polish, Requirements 4.1-4.4)."""
import os

from fastapi.testclient import TestClient
from hypothesis import given, settings, strategies as st

from app.main import VITE_DEV_ORIGINS, app, get_cors_origins

_entry = st.one_of(
    st.just("*"),
    st.just(""),
    st.just("   "),
    st.from_regex(r"https?://[a-z0-9.-]{1,20}(:[0-9]{2,5})?/?", fullmatch=True),
    st.text(alphabet=st.characters(blacklist_characters=",\x00", blacklist_categories=("Cs",)), max_size=15),
)
_padding = st.text(alphabet=" \t", max_size=2)


def _expected(entries: list[str]) -> list[str]:
    cleaned = [e.strip().rstrip("/") for e in entries]
    return [e for e in cleaned if e and e != "*"]


# Feature: final-polish, Property 6
@settings(max_examples=100, deadline=None)
@given(entries=st.lists(st.tuples(_padding, _entry, _padding), max_size=6))
def test_cors_origin_list_is_explicit_and_never_wildcard(entries):
    """Property 6: CORS origin list is explicit and never a wildcard.

    **Validates: Requirements 4.1, 4.2, 4.3, 4.4**
    """
    parts = [f"{a}{e}{b}" for a, e, b in entries]
    previous = os.environ.get("CORS_ORIGINS")
    os.environ["CORS_ORIGINS"] = ",".join(parts)
    try:
        origins = get_cors_origins()
    finally:
        if previous is None:
            os.environ.pop("CORS_ORIGINS", None)
        else:
            os.environ["CORS_ORIGINS"] = previous

    assert origins
    assert "*" not in origins
    expected = _expected(parts)
    assert origins == (expected or VITE_DEV_ORIGINS)


def test_preflight_rejects_delete_and_unlisted_origin():
    client = TestClient(app)
    listed = get_cors_origins()[0]

    ok = client.options(
        "/api/v1/auth/login",
        headers={
            "Origin": listed,
            "Access-Control-Request-Method": "POST",
            "Access-Control-Request-Headers": "Authorization, Content-Type",
        },
    )
    assert ok.status_code == 200
    assert ok.headers["access-control-allow-origin"] == listed

    delete = client.options(
        "/api/v1/auth/login",
        headers={"Origin": listed, "Access-Control-Request-Method": "DELETE"},
    )
    assert delete.status_code == 400
    assert "DELETE" not in delete.headers.get("access-control-allow-methods", "")

    unlisted = client.options(
        "/api/v1/auth/login",
        headers={"Origin": "https://evil.example.test", "Access-Control-Request-Method": "POST"},
    )
    assert "access-control-allow-origin" not in unlisted.headers

    simple = client.get("/health", headers={"Origin": "https://evil.example.test"})
    assert "access-control-allow-origin" not in simple.headers
