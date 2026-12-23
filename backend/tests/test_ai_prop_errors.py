"""Property test: Gemini error details never reach the response.

Requirements 3.4, 11.1, 14.3.
"""
import uuid

from hypothesis import HealthCheck, given, settings, strategies as st

from app.ai.assistant import FALLBACK_MESSAGE
from app.core.config import get_settings

URL = "/api/v1/ai/ask"

_EXCEPTION_TYPES = [
    Exception,
    RuntimeError,
    ValueError,
    TypeError,
    KeyError,
    OSError,
    ConnectionError,
    TimeoutError,
    PermissionError,
    LookupError,
    ArithmeticError,
]

# Printable text without surrogates/NULs so it survives JSON and DB encoding.
_message_text = st.text(
    alphabet=st.characters(blacklist_categories=("Cs", "Cc")), min_size=0, max_size=80
)


# Feature: ai-assistant, Property 11: Error details never reach the response
@settings(
    max_examples=100,
    deadline=None,
    suppress_health_check=[HealthCheck.function_scoped_fixture],
)
@given(
    exc_type=st.sampled_from(_EXCEPTION_TYPES),
    token=st.uuids(),
    extra=_message_text,
    include_key=st.booleans(),
)
def test_gemini_error_details_never_reach_response(
    client, users, fake_gemini, auth_headers, exc_type, token, extra, include_key
):
    api_key = (get_settings().gemini_api_key or "").strip()
    # The unique token makes the message impossible to match by accident.
    message = f"detail-{token.hex}-{extra}"
    if include_key and api_key:
        message += f" key={api_key}"
    fake_gemini.error = exc_type(message)

    resp = client.post(
        URL,
        json={"question": "How is my attendance?"},
        headers=auth_headers("student.a@example.test"),
    )

    assert resp.status_code == 200
    body = resp.json()
    assert body == {"answer": FALLBACK_MESSAGE, "fallback": True}
    assert token.hex not in resp.text
    assert message not in resp.text
    assert str(fake_gemini.error) not in resp.text
    if api_key:
        assert api_key not in resp.text
