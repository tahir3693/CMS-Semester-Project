"""Unit tests: GET /api/v1/hostel/dashboard counts follow every state change.

Counts are compared as deltas against a baseline read in the same test, so the
tests do not depend on pre-existing rows.

Validates: Requirements 14.9
"""
import uuid

import pytest

from app.models.complaint import Complaint
from app.models.hostel_application import HostelApplication

from conftest import make_extra_student

BASE = "/api/v1/hostel"
DASH = f"{BASE}/dashboard"
ADMIN = "hostel.admin@example.test"


@pytest.fixture
def headers(users, auth_headers):
    return auth_headers(ADMIN)


def _dash(client, headers):
    resp = client.get(DASH, headers=headers)
    assert resp.status_code == 200, resp.text
    return resp.json()


def _assert_delta(client, headers, before, **expected):
    after = _dash(client, headers)
    for key in before:
        assert after[key] - before[key] == expected.get(key, 0), (
            key,
            before[key],
            after[key],
        )
    return after


def _room(client, headers, capacity=2):
    resp = client.post(
        f"{BASE}/rooms",
        json={
            "building": "Block-D",
            "room_number": f"D-{uuid.uuid4().hex[:8]}",
            "capacity": capacity,
        },
        headers=headers,
    )
    assert resp.status_code == 201, resp.text
    return resp.json()


def _bed(client, headers, room_id, label):
    resp = client.post(
        f"{BASE}/rooms/{room_id}/beds", json={"bed_label": label}, headers=headers
    )
    assert resp.status_code == 201, resp.text
    return resp.json()


def _application(db_session, status="approved"):
    student = make_extra_student(db_session)
    row = HostelApplication(student_id=student.id, status=status)
    db_session.add(row)
    db_session.commit()
    return row


def _complaint(db_session, users, status="open"):
    c = Complaint(
        student_id=users["student_a"].student.id, status=status, description="Leak"
    )
    db_session.add(c)
    db_session.commit()
    return c


def test_dashboard_counts_after_room_and_bed_creation(client, headers):
    before = _dash(client, headers)
    room = _room(client, headers)
    _assert_delta(client, headers, before, total_rooms=1)

    _bed(client, headers, room["id"], "A")
    mid = _assert_delta(client, headers, before, total_rooms=1, total_beds=1, available_beds=1)

    _bed(client, headers, room["id"], "B")
    _assert_delta(client, headers, mid, total_beds=1, available_beds=1)


def test_dashboard_counts_after_allocation_and_release(client, db_session, headers):
    room = _room(client, headers)
    bed = _bed(client, headers, room["id"], "A")
    application = _application(db_session)
    before = _dash(client, headers)
    assert before["approved_unallocated_applications"] >= 1

    resp = client.post(
        f"{BASE}/allocations",
        json={"application_id": application.id, "bed_id": bed["id"]},
        headers=headers,
    )
    assert resp.status_code == 201, resp.text
    allocation_id = resp.json()["id"]
    _assert_delta(
        client,
        headers,
        before,
        available_beds=-1,
        occupied_beds=1,
        approved_unallocated_applications=-1,
    )

    resp = client.patch(
        f"{BASE}/allocations/{allocation_id}", json={"active": False}, headers=headers
    )
    assert resp.status_code == 200, resp.text
    _assert_delta(client, headers, before)


def test_dashboard_counts_after_bed_marked_unavailable_and_back(client, headers):
    room = _room(client, headers)
    bed = _bed(client, headers, room["id"], "A")
    before = _dash(client, headers)

    resp = client.patch(
        f"{BASE}/beds/{bed['id']}", json={"is_unavailable": True}, headers=headers
    )
    assert resp.status_code == 200, resp.text
    _assert_delta(client, headers, before, available_beds=-1, unavailable_beds=1)

    resp = client.patch(
        f"{BASE}/beds/{bed['id']}", json={"is_unavailable": False}, headers=headers
    )
    assert resp.status_code == 200, resp.text
    _assert_delta(client, headers, before)


def test_dashboard_counts_after_application_review(client, db_session, headers):
    to_approve = _application(db_session, status="pending")
    to_reject = _application(db_session, status="pending")
    before = _dash(client, headers)

    resp = client.patch(
        f"{BASE}/applications/{to_approve.id}",
        json={"status": "approved"},
        headers=headers,
    )
    assert resp.status_code == 200, resp.text
    after_approve = _assert_delta(
        client,
        headers,
        before,
        pending_applications=-1,
        approved_unallocated_applications=1,
    )

    resp = client.patch(
        f"{BASE}/applications/{to_reject.id}",
        json={"status": "rejected", "rejection_reason": "No vacancy"},
        headers=headers,
    )
    assert resp.status_code == 200, resp.text
    _assert_delta(client, headers, after_approve, pending_applications=-1)


def test_dashboard_counts_after_complaint_status_change(
    client, db_session, users, headers
):
    complaint = _complaint(db_session, users)
    before = _dash(client, headers)
    url = f"{BASE}/complaints/{complaint.id}"
    admin_id = users["hostel_admin"].id

    resp = client.patch(
        url, json={"assigned_to_user_id": admin_id, "status": "in_progress"}, headers=headers
    )
    assert resp.status_code == 200, resp.text
    mid = _assert_delta(
        client, headers, before, open_complaints=-1, in_progress_complaints=1
    )

    resp = client.patch(
        url, json={"status": "resolved", "resolution_note": "Fixed"}, headers=headers
    )
    assert resp.status_code == 200, resp.text
    _assert_delta(client, headers, mid, in_progress_complaints=-1)
