"""Property test: the model request is independent of the question and body identity.

Feature: ai-assistant, Property 7: The model request does not depend on the question
or on body-supplied identity.

**Validates: Requirements 1.4, 1.5, 7.4, 7.6, 9.5**
"""
from hypothesis import HealthCheck, given, settings
from hypothesis import strategies as st

from app.ai.assistant import SYSTEM_PROMPT

URL = "/api/v1/ai/ask"

_question = st.text(min_size=1, max_size=200).filter(lambda s: s.strip() != "")
_extra_fields = st.fixed_dictionaries(
    {},
    optional={
        "student_id": st.one_of(st.integers(), st.text(max_size=20)),
        "user_id": st.one_of(st.integers(), st.text(max_size=20)),
        "role": st.sampled_from(["student", "faculty", "hostel_admin", "system_admin", "x"]),
    },
)
_EMAILS = ["student.a@example.test", "faculty.a@example.test"]


# Feature: ai-assistant, Property 7
@settings(
    max_examples=100,
    deadline=None,
    suppress_health_check=[HealthCheck.function_scoped_fixture],
)
@given(
    email=st.sampled_from(_EMAILS),
    q1=_question,
    q2=_question,
    extra1=_extra_fields,
    extra2=_extra_fields,
)
def test_model_request_independent_of_question_and_body_identity(
    client, users, auth_headers, fake_gemini, email, q1, q2, extra1, extra2
):
    headers = auth_headers(email)
    fake_gemini.calls.clear()

    r1 = client.post(URL, json={"question": q1, **extra1}, headers=headers)
    r2 = client.post(URL, json={"question": q2, **extra2}, headers=headers)
    assert r1.status_code == 200, r1.text
    assert r2.status_code == 200, r2.text

    assert len(fake_gemini.calls) == 2
    c1, c2 = fake_gemini.calls
    assert c1["context_json"].encode() == c2["context_json"].encode()
    assert c1["system_prompt"] == c2["system_prompt"] == SYSTEM_PROMPT
