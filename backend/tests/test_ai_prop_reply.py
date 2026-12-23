"""Property test for POST /api/v1/ai/ask reply handling.

Feature: ai-assistant, Property 10: Replies pass through and empty replies fall back
**Validates: Requirements 3.2, 11.3**
"""
from hypothesis import given, settings, strategies as st

from app.ai.assistant import FALLBACK_MESSAGE

URL = "/api/v1/ai/ask"

# Non-blank replies: arbitrary text with at least one non-whitespace character.
non_blank_replies = st.text(max_size=200).filter(lambda s: s.strip() != "")
# Blank replies: None, empty, or whitespace-only.
blank_replies = st.one_of(
    st.none(),
    st.just(""),
    st.text(alphabet=" \t\n\r\x0b\x0c\u00a0\u2003", max_size=30),
)


def test_replies_pass_through_and_blank_replies_fall_back(client, users, auth_headers, fake_gemini):
    headers = auth_headers("student.a@example.test")

    def ask(reply):
        fake_gemini.reply = reply
        resp = client.post(URL, json={"question": "How is my attendance?"}, headers=headers)
        assert resp.status_code == 200, resp.text
        return resp.json()

    # Feature: ai-assistant, Property 10
    @settings(max_examples=100, deadline=None)
    @given(reply=non_blank_replies)
    def check_pass_through(reply):
        body = ask(reply)
        assert body["answer"] == reply
        assert body["fallback"] is False

    # Feature: ai-assistant, Property 10
    @settings(max_examples=100, deadline=None)
    @given(reply=blank_replies)
    def check_fallback(reply):
        body = ask(reply)
        assert body["answer"] == FALLBACK_MESSAGE
        assert body["fallback"] is True

    check_pass_through()
    check_fallback()
