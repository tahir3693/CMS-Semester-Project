"""Feature: student-portal, Properties 13-17: student hostel view and application creation.

**Validates: Requirements 9.1, 9.2, 9.4, 9.7, 9.8, 10.2, 10.3, 10.4, 10.5, 10.6, 10.7, 13.1, 13.2, 13.3**

Hypothesis examples share one rolled-back transaction per test, so each example
first deletes the fixture students' hostel applications (allocations cascade).
"""
import uuid
from datetime import datetime, timedelta, timezone

from hypothesis import HealthCheck, given, settings, strategies as st
from sqlalchemy import delete, func, select

from app.models.hostel_allocation import HostelAllocation
from app.models.hostel_application import HostelApplication
from app.models.hostel_bed import HostelBed
from app.models.hostel_room import HostelRoom

HOSTEL_URL = "/api/v1/students/me/hostel"
APPLY_URL = "/api/v1/students/me/hostel/application"
BASE_TS = datetime(2024, 1, 1, tzinfo=timezone.utc)
ROOM_TYPES = ["single", "double", "shared"]
SETTINGS = dict(max_examples=25, deadline=None, suppress_health_check=list(HealthCheck))

# Letters and inner spaces only, so str.strip() in test and validator agree.
_text = st.text(alphabet="abcdefghijklmnopqrstuvwxyz ", max_size=40)
_reqs = st.none() | _text
state_st = st.sampled_from(["none", "pending", "approved", "rejected"])


def _clear(db, *students):
    ids = [s.id for s in students]
    db.execute(delete(HostelApplication).where(HostelApplication.student_id.in_(ids)))
    db.flush()
    db.expire_all()


def _count(db, student):
    return db.scalar(
        select(func.count()).select_from(HostelApplication).where(
            HostelApplication.student_id == student.id
        )
    )


def _make_state(db, student, state, with_allocation, reqs, reason, room_type, tag, older_rejected):
    """Create the student's application/allocation state. Returns (app, room, bed, alloc)."""
    if state == "none":
        return None, None, None, None
    if older_rejected:
        db.add(
            HostelApplication(
                student_id=student.id,
                status="rejected",
                submitted_at=BASE_TS - timedelta(days=5),
                rejection_reason="older",
                preferred_room_type="single",
            )
        )
    app_row = HostelApplication(
        student_id=student.id,
        status=state,
        submitted_at=BASE_TS + timedelta(hours=1),
        rejection_reason=reason if state == "rejected" else None,
        preferred_room_type=room_type,
        special_requirements=reqs,
    )
    db.add(app_row)
    db.flush()
    room = bed = alloc = None
    if with_allocation:
        room = HostelRoom(room_number=f"{tag}{uuid.uuid4().hex[:8]}", capacity=2)
        db.add(room)
        db.flush()
        bed = HostelBed(room_id=room.id, bed_label=f"B{uuid.uuid4().hex[:6]}")
        db.add(bed)
        db.flush()
        alloc = HostelAllocation(
            application_id=app_row.id,
            bed_id=bed.id,
            active=True,
            allocated_at=BASE_TS + timedelta(hours=2),
        )
        db.add(alloc)
        db.flush()
    return app_row, room, bed, alloc


def _dt(value):
    return datetime.fromisoformat(value.replace("Z", "+00:00"))


@settings(**SETTINGS)
@given(
    state=state_st,
    with_allocation=st.booleans(),
    reqs=_reqs,
    reason=st.none() | _text,
    room_type=st.sampled_from(ROOM_TYPES),
    older_rejected=st.booleans(),
)
def test_property_13_hostel_view_deterministic(
    client, db_session, users, auth_headers, state, with_allocation, reqs, reason,
    room_type, older_rejected,
):
    # Feature: student-portal, Property 13: Hostel view is a deterministic function of state
    a = users["student_a"].student
    _clear(db_session, a, users["student_b"].student)
    app_row, room, bed, alloc = _make_state(
        db_session, a, state, with_allocation, reqs, reason, room_type, "R", older_rejected
    )

    resp = client.get(HOSTEL_URL, headers=auth_headers(users["student_a"].email))
    assert resp.status_code == 200, resp.text
    body = resp.json()

    if app_row is None:
        assert body["application"] is None
        assert body["allocation"] is None
        assert body["can_apply"] is True
        return

    view = body["application"]
    assert view["id"] == app_row.id
    assert view["status"] == state
    assert view["preferred_room_type"] == room_type
    assert view["special_requirements"] == reqs
    assert _dt(view["submitted_at"]) == app_row.submitted_at
    assert view["remarks"] == (reason if state == "rejected" else None)

    if alloc is None:
        assert body["allocation"] is None
    else:
        assert body["allocation"]["room_number"] == room.room_number
        assert body["allocation"]["bed_label"] == bed.bed_label
        assert _dt(body["allocation"]["allocated_at"]) == alloc.allocated_at
    assert body["can_apply"] is (state == "rejected")


@settings(**SETTINGS)
@given(
    a_state=state_st,
    b_state=st.sampled_from(["pending", "approved", "rejected"]),
    a_alloc=st.booleans(),
    b_alloc=st.just(True),
    where=st.sampled_from(["query", "body", "header"]),
    caller=st.sampled_from(["student_a", "student_b"]),
)
def test_property_14_hostel_view_isolation(
    client, db_session, users, auth_headers, a_state, b_state, a_alloc, b_alloc, where, caller,
):
    # Feature: student-portal, Property 14: Hostel view isolation
    a, b = users["student_a"].student, users["student_b"].student
    _clear(db_session, a, b)
    _make_state(db_session, a, a_state, a_alloc, "A-needs", "A-reason", "single", "RA", False)
    _make_state(db_session, b, b_state, b_alloc, "B-needs", "B-reason", "shared", "RB", False)

    me, other = (a, b) if caller == "student_a" else (b, a)
    headers = auth_headers(users[caller].email)
    baseline = client.get(HOSTEL_URL, headers=headers)
    assert baseline.status_code == 200, baseline.text

    supplied = {"student_id": other.id, "id": other.id, "user_id": other.user_id}
    kwargs, hdrs = {}, dict(headers)
    if where == "query":
        kwargs["params"] = supplied
    elif where == "body":
        kwargs["json"] = supplied
    else:
        hdrs["X-Student-Id"] = str(other.id)
    resp = client.request("GET", HOSTEL_URL, headers=hdrs, **kwargs)

    assert resp.status_code == 200, resp.text
    assert resp.json() == baseline.json()
    other_tag = "B" if other is b else "A"
    assert f"{other_tag}-needs" not in resp.text
    assert f"{other_tag}-reason" not in resp.text
    assert f"R{other_tag}" not in resp.text
    if baseline.json()["application"] is not None:
        mine = db_session.scalar(
            select(HostelApplication.id).where(HostelApplication.student_id == me.id)
        )
        assert baseline.json()["application"]["id"] == mine


@settings(**SETTINGS)
@given(
    prior=st.sampled_from(["none", "rejected"]),
    room_type=st.sampled_from(ROOM_TYPES),
    reqs=_reqs,
    pad=st.text(alphabet=" \t", max_size=4),
    where=st.sampled_from(["query", "header"]),
)
def test_property_15_application_created_once(
    client, db_session, users, auth_headers, prior, room_type, reqs, pad, where,
):
    # Feature: student-portal, Property 15: Application creation succeeds exactly once when none is active
    a, b = users["student_a"].student, users["student_b"].student
    _clear(db_session, a, b)
    if prior == "rejected":
        _make_state(db_session, a, "rejected", False, None, "no", "double", "R", False)
    before_a, before_b = _count(db_session, a), _count(db_session, b)

    body = {"preferred_room_type": room_type}
    if reqs is not None:
        body["special_requirements"] = pad + reqs + pad
    headers = auth_headers(users["student_a"].email)
    kwargs = {"params": {"student_id": b.id}} if where == "query" else {}
    hdrs = dict(headers)
    if where == "header":
        hdrs["X-Student-Id"] = str(b.id)

    resp = client.post(APPLY_URL, json=body, headers=hdrs, **kwargs)
    assert resp.status_code == 201, resp.text
    out = resp.json()
    expected_reqs = (reqs.strip() or None) if reqs is not None else None
    assert out["status"] == "pending"
    assert out["preferred_room_type"] == room_type
    assert out["special_requirements"] == expected_reqs

    db_session.expire_all()
    row = db_session.get(HostelApplication, out["id"])
    assert row.student_id == a.id
    assert row.status == "pending"
    assert row.special_requirements == expected_reqs
    assert _count(db_session, a) == before_a + 1
    assert _count(db_session, b) == before_b

    # Second attempt is refused: it succeeds exactly once.
    again = client.post(APPLY_URL, json=body, headers=headers)
    assert again.status_code == 409
    assert _count(db_session, a) == before_a + 1


@settings(**SETTINGS)
@given(
    state=st.sampled_from(["pending", "approved"]),
    with_allocation=st.booleans(),
    room_type=st.sampled_from(ROOM_TYPES),
    reqs=_reqs,
)
def test_property_16_application_rejected_while_active(
    client, db_session, users, auth_headers, state, with_allocation, room_type, reqs,
):
    # Feature: student-portal, Property 16: Hostel application rejected while active
    a = users["student_a"].student
    _clear(db_session, a)
    _make_state(db_session, a, state, with_allocation and state == "approved", None, None,
                "double", "R", False)
    before = _count(db_session, a)

    body = {"preferred_room_type": room_type}
    if reqs is not None:
        body["special_requirements"] = reqs
    resp = client.post(APPLY_URL, json=body, headers=auth_headers(users["student_a"].email))
    assert resp.status_code == 409, resp.text
    assert _count(db_session, a) == before


_invalid_room = st.one_of(
    st.just(None),  # sentinel: field missing
    st.text(max_size=12).filter(lambda s: s not in ROOM_TYPES),
    st.integers(),
    st.just("SINGLE"),
)


@settings(**SETTINGS)
@given(
    kind=st.sampled_from(["room_type", "too_long", "extra_field"]),
    bad_room=_invalid_room,
    extra_len=st.integers(min_value=1, max_value=40),
    extra_name=st.sampled_from(
        ["status", "rejection_reason", "submitted_at", "student_id", "remarks", "unknown"]
    ),
    room_type=st.sampled_from(ROOM_TYPES),
)
def test_property_17_application_input_validation(
    client, db_session, users, auth_headers, kind, bad_room, extra_len, extra_name, room_type,
):
    # Feature: student-portal, Property 17: Hostel application input validation
    a = users["student_a"].student
    _clear(db_session, a)

    if kind == "room_type":
        body = {} if bad_room is None else {"preferred_room_type": bad_room}
    elif kind == "too_long":
        body = {
            "preferred_room_type": room_type,
            "special_requirements": " " + "x" * (500 + extra_len) + " ",
        }
    else:
        body = {"preferred_room_type": room_type, extra_name: "approved"}

    resp = client.post(APPLY_URL, json=body, headers=auth_headers(users["student_a"].email))
    assert resp.status_code == 422, resp.text
    assert _count(db_session, a) == 0
