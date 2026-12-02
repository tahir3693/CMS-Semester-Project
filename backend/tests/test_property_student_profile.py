"""Feature: student-portal, Properties 1-3: student profile contact details.

**Validates: Requirements 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.8, 3.11, 13.1, 13.2, 13.3**
"""
import re

from hypothesis import HealthCheck, given, settings, strategies as st

URL = "/api/v1/students/me"
PHONE_RE = re.compile(r"^\+?\d{7,15}$")
ADDRESS_ALPHABET = st.characters(min_codepoint=32, max_codepoint=126)

valid_phone = st.from_regex(r"\+?[0-9]{7,15}", fullmatch=True)
valid_address = st.text(ADDRESS_ALPHABET, min_size=0, max_size=255).map(str.strip).filter(
    lambda s: len(s) <= 255
)
# Optionally padded with whitespace so trimming is exercised.
padding = st.text(st.sampled_from([" ", "\t"]), max_size=3)

SETTINGS = settings(max_examples=25, deadline=None, suppress_health_check=list(HealthCheck))

PROTECTED_FIELDS = ["full_name", "email", "roll_number", "program", "role", "user_id", "id"]


def _snapshot(client, headers):
    resp = client.get(URL, headers=headers)
    assert resp.status_code == 200, resp.text
    return resp.json()


@SETTINGS
@given(
    first_phone=st.one_of(st.none(), valid_phone),
    first_address=st.one_of(st.none(), valid_address),
    phone=st.one_of(st.none(), valid_phone),
    address=st.one_of(st.none(), valid_address),
    send_phone=st.booleans(),
    send_address=st.booleans(),
    pad=padding,
)
def test_property_1_contact_details_round_trip(
    client, db_session, users, auth_headers,
    first_phone, first_address, phone, address, send_phone, send_address, pad,
):
    # Feature: student-portal, Property 1: Contact details round trip
    headers = auth_headers(users["student_a"].email)
    seed = client.patch(URL, headers=headers, json={"phone": first_phone, "address": first_address})
    assert seed.status_code == 200, seed.text
    before = _snapshot(client, headers)

    body = {}
    if send_phone:
        body["phone"] = None if phone is None else f"{pad}{phone}{pad}"
    if send_address:
        body["address"] = None if address is None else f"{pad}{address}{pad}"
    if not body:
        body["phone"] = phone
        send_phone = True

    resp = client.patch(URL, headers=headers, json=body)
    assert resp.status_code == 200, resp.text
    after = _snapshot(client, headers)
    assert resp.json() == after

    if send_phone:
        assert after["phone"] == (phone or None)
    else:
        assert after["phone"] == before["phone"]
    if send_address:
        assert after["address"] == (address or None)
    else:
        assert after["address"] == before["address"]
    for key in ("id", "user_id", "roll_number", "program", "full_name", "email"):
        assert after[key] == before[key]


invalid_phone = st.text(ADDRESS_ALPHABET, min_size=1, max_size=30).filter(
    lambda s: s.strip() != "" and not PHONE_RE.fullmatch(s.strip())
)
too_long_address = st.text(
    st.characters(min_codepoint=33, max_codepoint=126), min_size=256, max_size=300
)


@st.composite
def bad_patch_bodies(draw):
    kind = draw(st.sampled_from(["unknown", "phone", "address"]))
    if kind == "unknown":
        body = {draw(st.sampled_from(PROTECTED_FIELDS)): draw(st.one_of(st.text(max_size=20), st.integers()))}
        if draw(st.booleans()):
            body["phone"] = draw(valid_phone)
        return body
    if kind == "phone":
        return {"phone": draw(invalid_phone)}
    return {"address": draw(too_long_address)}


@SETTINGS
@given(
    first_phone=valid_phone,
    first_address=valid_address,
    body=bad_patch_bodies(),
)
def test_property_2_patch_rejects_unknown_or_invalid_fields(
    client, db_session, users, auth_headers, first_phone, first_address, body,
):
    # Feature: student-portal, Property 2: Profile patch rejects unknown or invalid fields
    headers = auth_headers(users["student_a"].email)
    seed = client.patch(URL, headers=headers, json={"phone": first_phone, "address": first_address})
    assert seed.status_code == 200, seed.text
    before = _snapshot(client, headers)

    resp = client.patch(URL, headers=headers, json=body)
    assert resp.status_code == 422, resp.text
    assert _snapshot(client, headers) == before


@SETTINGS
@given(
    b_phone=st.one_of(st.none(), valid_phone),
    b_address=st.one_of(st.none(), valid_address),
    a_phone=valid_phone,
    a_address=valid_address,
    where=st.sampled_from(["query", "body", "header"]),
    junk_id=st.integers(min_value=-10, max_value=10_000),
)
def test_property_3_profile_updates_isolated_per_student(
    client, db_session, users, auth_headers,
    b_phone, b_address, a_phone, a_address, where, junk_id,
):
    # Feature: student-portal, Property 3: Profile updates are isolated per student
    a, b = users["student_a"], users["student_b"]
    headers_a = auth_headers(a.email)
    headers_b = auth_headers(b.email)
    seed = client.patch(URL, headers=headers_b, json={"phone": b_phone, "address": b_address})
    assert seed.status_code == 200, seed.text
    b_before = _snapshot(client, headers_b)

    kwargs, hdrs = {}, dict(headers_a)
    body = {"phone": a_phone, "address": a_address}
    if where == "query":
        kwargs["params"] = {"student_id": b.student.id, "id": junk_id, "user_id": b.id}
    elif where == "header":
        hdrs["X-Student-Id"] = str(b.student.id)
    kwargs["json"] = body
    resp = client.patch(URL, headers=hdrs, **kwargs)
    assert resp.status_code == 200, resp.text
    assert resp.json()["email"] == a.email
    assert resp.json()["phone"] == (a_phone or None)
    assert resp.json()["address"] == (a_address or None)

    assert _snapshot(client, headers_b) == b_before
    db_session.refresh(b.student)
    assert b.student.phone == b_before["phone"]
    assert b.student.address == b_before["address"]


def test_property_3_body_supplied_identifier_is_rejected_not_applied(
    client, db_session, users, auth_headers,
):
    # A foreign student_id in the PATCH body is an unknown field: 422, B untouched.
    a, b = users["student_a"], users["student_b"]
    headers_b = auth_headers(b.email)
    b_before = _snapshot(client, headers_b)
    resp = client.patch(
        URL,
        headers=auth_headers(a.email),
        json={"student_id": b.student.id, "phone": "+923001234567"},
    )
    assert resp.status_code == 422
    assert _snapshot(client, headers_b) == b_before
