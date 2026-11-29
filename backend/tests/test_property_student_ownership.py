"""Feature: db-auth, Property 11: Student data ownership is JWT-derived and leak-proof.

**Validates: Requirements 5.4, 5.5**
"""
from hypothesis import HealthCheck, given, settings, strategies as st

ids = st.integers(min_value=-10, max_value=10_000)


@settings(max_examples=30, deadline=None, suppress_health_check=list(HealthCheck))
@given(
    caller=st.sampled_from(["student_a", "student_b"]),
    extra_id=ids,
    use_own_ids=st.booleans(),
    where=st.sampled_from(["query", "body", "header"]),
)
def test_me_always_returns_caller_even_with_supplied_ids(
    client, users, auth_headers, caller, extra_id, use_own_ids, where
):
    other = "student_b" if caller == "student_a" else "student_a"
    other_user = users[other]
    headers = auth_headers(users[caller].email)
    # Offer the other student's identifiers (and random ones) in every position.
    supplied = {
        "id": other_user.student.id if not use_own_ids else extra_id,
        "student_id": other_user.student.id,
        "user_id": other_user.id,
        "extra": extra_id,
    }
    kwargs = {}
    if where == "query":
        kwargs["params"] = supplied
    elif where == "body":
        kwargs["json"] = supplied
    else:
        headers = {**headers, "X-Student-Id": str(other_user.student.id)}
    resp = client.request("GET", "/api/v1/students/me", headers=headers, **kwargs)
    assert resp.status_code == 200
    body = resp.json()
    assert body["user_id"] == users[caller].id
    assert body["email"] == users[caller].email
    assert other_user.email not in resp.text
    assert other_user.student.roll_number not in resp.text
