"""Property tests for hostel rules (available beds, application list, review).

# Feature: dashboards, Property 13: Available beds excludes only actively allocated beds
**Validates: Requirements 9.3**

# Feature: dashboards, Property 14: Hostel application list ordering and status filter
**Validates: Requirements 10.1, 10.3**

# Feature: dashboards, Property 15: Application list responses never expose unlisted fields
**Validates: Requirements 10.5**

# Feature: dashboards, Property 16: Approving a pending application only changes status and reason
**Validates: Requirements 11.1, 11.3**

# Feature: dashboards, Property 17: Rejecting stores the trimmed reason
**Validates: Requirements 11.2**

# Feature: dashboards, Property 18: Invalid rejection reasons are rejected without side effects
**Validates: Requirements 11.4**

# Feature: dashboards, Property 19: Reviewing a non-pending application is refused
**Validates: Requirements 11.7**

Each Hypothesis example adds its own rows to the per-test rolled-back transaction;
assertions only consider rows created by that example (or compare before/after).
"""
import itertools
from datetime import datetime, timedelta, timezone

from hypothesis import HealthCheck, given, settings, strategies as st
from sqlalchemy import select

from app.models.hostel_allocation import HostelAllocation
from app.models.hostel_application import HostelApplication
from app.models.hostel_bed import HostelBed
from app.models.hostel_room import HostelRoom
from app.services.hostel import count_available_beds
from conftest import make_extra_student

_counter = itertools.count(1)
BASE_TS = datetime(2024, 1, 1, tzinfo=timezone.utc)
STATUSES = ["pending", "approved", "rejected"]
SETTINGS = dict(max_examples=25, deadline=None, suppress_health_check=list(HealthCheck))

_ts = st.integers(0, 4).map(lambda h: BASE_TS + timedelta(hours=h))  # few values -> ties


def _make_application(db, student, status="pending", submitted_at=None, reason=None):
    # Only one pending/approved application is allowed per student, so each active
    # application gets its own fictional student; rejected ones may share `student`.
    if status in ("pending", "approved"):
        student = make_extra_student(db)
    app_row = HostelApplication(
        student_id=student.id,
        status=status,
        submitted_at=submitted_at or BASE_TS,
        rejection_reason=reason,
    )
    db.add(app_row)
    db.flush()
    return app_row


def _snapshot_allocations(db):
    rows = db.execute(
        select(
            HostelAllocation.id,
            HostelAllocation.application_id,
            HostelAllocation.bed_id,
            HostelAllocation.active,
        ).order_by(HostelAllocation.id)
    ).all()
    return [tuple(r) for r in rows]


def _headers_factory(users, auth_headers):
    cache = {}

    def headers():
        if "h" not in cache:
            cache["h"] = auth_headers(users["hostel_admin"].email)
        return cache["h"]

    return headers


def _state(db, app_id):
    db.expire_all()
    row = db.get(HostelApplication, app_id)
    return row.status, row.rejection_reason


# --- Property 13 -----------------------------------------------------------
@settings(**SETTINGS)
@given(
    beds=st.lists(
        st.lists(st.booleans(), max_size=3),  # per bed: active flags of its allocations
        max_size=8,
    )
)
def test_property_13_available_beds(db_session, users, beds):
    student = users["student_a"].student
    before = count_available_beds(db_session)
    n = next(_counter)
    room = HostelRoom(room_number=f"R{n}", capacity=8)
    db_session.add(room)
    db_session.flush()
    expected_new = 0
    for i, flags in enumerate(beds):
        bed = HostelBed(room_id=room.id, bed_label=f"B{i}")
        db_session.add(bed)
        db_session.flush()
        # At most one active allocation per bed (partial unique index).
        seen_active = False
        for flag in flags:
            active = flag and not seen_active
            seen_active = seen_active or active
            app_row = _make_application(db_session, student, "approved")
            db_session.add(
                HostelAllocation(application_id=app_row.id, bed_id=bed.id, active=active)
            )
        db_session.flush()
        if not seen_active:
            expected_new += 1
    assert count_available_beds(db_session) == before + expected_new


# --- Property 14 -----------------------------------------------------------
@settings(**SETTINGS)
@given(specs=st.lists(st.tuples(st.sampled_from(STATUSES), _ts), max_size=8))
def test_property_14_list_ordering_and_filter(client, db_session, users, auth_headers, specs):
    headers = _headers_factory(users, auth_headers)
    student = users["student_a"].student
    created = [_make_application(db_session, student, s, ts) for s, ts in specs]
    mine = {a.id: a for a in created}

    def order(apps):
        return [
            a.id for a in sorted(apps, key=lambda a: (a.submitted_at, a.id), reverse=True)
        ]

    resp = client.get("/api/v1/hostel/applications", headers=headers())
    assert resp.status_code == 200
    body = resp.json()
    assert [b["id"] for b in body if b["id"] in mine] == order(created)

    for status in STATUSES:
        resp = client.get(
            "/api/v1/hostel/applications", params={"status": status}, headers=headers()
        )
        assert resp.status_code == 200
        body = resp.json()
        assert all(b["status"] == status for b in body)
        assert [b["id"] for b in body if b["id"] in mine] == order(
            [a for a in created if a.status == status]
        )


# --- Property 15 -----------------------------------------------------------
@settings(**SETTINGS)
@given(specs=st.lists(st.tuples(st.sampled_from(STATUSES), st.none() | st.text(max_size=20)), min_size=1, max_size=5))
def test_property_15_no_unlisted_fields(client, db_session, users, auth_headers, specs):
    headers = _headers_factory(users, auth_headers)
    student = users["student_a"].student
    for status, reason in specs:
        _make_application(
            db_session, student, status, reason=reason.replace("\x00", "") if reason else None
        )
    resp = client.get("/api/v1/hostel/applications", headers=headers())
    assert resp.status_code == 200
    allowed = {
        "id",
        "student_full_name",
        "student_roll_number",
        "status",
        "rejection_reason",
        "submitted_at",
    }
    for item in resp.json():
        assert set(item) == allowed
    assert "password_hash" not in resp.text
    assert users["student_a"].password_hash not in resp.text


# --- Property 16 -----------------------------------------------------------
@settings(**SETTINGS)
@given(has_allocation=st.booleans(), stale_reason=st.none() | st.just("old reason"))
def test_property_16_approve_changes_only_status_and_reason(
    client, db_session, users, auth_headers, has_allocation, stale_reason
):
    headers = _headers_factory(users, auth_headers)
    student = users["student_a"].student
    if has_allocation:
        other = _make_application(db_session, student, "approved")
        room = HostelRoom(room_number=f"R{next(_counter)}", capacity=2)
        db_session.add(room)
        db_session.flush()
        bed = HostelBed(room_id=room.id, bed_label="B1")
        db_session.add(bed)
        db_session.flush()
        db_session.add(HostelAllocation(application_id=other.id, bed_id=bed.id, active=True))
    target = _make_application(db_session, student, "pending", reason=stale_reason)
    db_session.flush()
    before = _snapshot_allocations(db_session)

    resp = client.patch(
        f"/api/v1/hostel/applications/{target.id}",
        json={"status": "approved"},
        headers=headers(),
    )
    assert resp.status_code == 200
    assert _state(db_session, target.id) == ("approved", None)
    assert resp.json()["status"] == "approved"
    assert resp.json()["rejection_reason"] is None
    assert _snapshot_allocations(db_session) == before


# --- Property 17 -----------------------------------------------------------
_reason_chars = st.characters(blacklist_categories=("Cs", "Cc"))
_valid_reason = st.text(_reason_chars | st.just(" "), max_size=520).filter(
    lambda s: 1 <= len(s.strip()) <= 500
)


@settings(**SETTINGS)
@given(reason=_valid_reason)
def test_property_17_rejection_stores_trimmed_reason(
    client, db_session, users, auth_headers, reason
):
    headers = _headers_factory(users, auth_headers)
    target = _make_application(db_session, users["student_a"].student)
    resp = client.patch(
        f"/api/v1/hostel/applications/{target.id}",
        json={"status": "rejected", "rejection_reason": reason},
        headers=headers(),
    )
    assert resp.status_code == 200, resp.text
    assert _state(db_session, target.id) == ("rejected", reason.strip())
    assert resp.json()["rejection_reason"] == reason.strip()


# --- Property 18 -----------------------------------------------------------
_invalid_body = st.one_of(
    st.just({"status": "rejected"}),
    st.just({"status": "rejected", "rejection_reason": None}),
    st.text(" \t\n", max_size=10).map(
        lambda s: {"status": "rejected", "rejection_reason": s}
    ),
    st.tuples(st.integers(501, 600), st.text(" \t", max_size=3)).map(
        lambda t: {
            "status": "rejected",
            "rejection_reason": t[1] + "a" * t[0] + t[1],
        }
    ),
)


@settings(**SETTINGS)
@given(body=_invalid_body)
def test_property_18_invalid_reason_rejected(client, db_session, users, auth_headers, body):
    headers = _headers_factory(users, auth_headers)
    target = _make_application(db_session, users["student_a"].student)
    before = _state(db_session, target.id)
    resp = client.patch(
        f"/api/v1/hostel/applications/{target.id}", json=body, headers=headers()
    )
    assert resp.status_code == 422
    assert _state(db_session, target.id) == before == ("pending", None)


# --- Property 19 -----------------------------------------------------------
@settings(**SETTINGS)
@given(
    current=st.sampled_from(["approved", "rejected"]),
    decision=st.sampled_from(["approved", "rejected"]),
    reason=st.text(st.characters(whitelist_categories=("Ll",)), min_size=1, max_size=30),
)
def test_property_19_non_pending_refused(
    client, db_session, users, auth_headers, current, decision, reason
):
    headers = _headers_factory(users, auth_headers)
    stored_reason = "original reason" if current == "rejected" else None
    target = _make_application(
        db_session, users["student_a"].student, current, reason=stored_reason
    )
    body = {"status": decision}
    if decision == "rejected":
        body["rejection_reason"] = reason
    resp = client.patch(
        f"/api/v1/hostel/applications/{target.id}", json=body, headers=headers()
    )
    assert resp.status_code == 409
    assert _state(db_session, target.id) == (current, stored_reason)
