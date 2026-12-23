"""Endpoint tests for the hostel dashboard and application review endpoints.

Validates: Requirements 9.1, 9.2, 9.4-9.7, 10.1, 10.4, 10.6, 10.7, 11.1-11.7, 11.9,
11.10, 18.1, 18.2, 18.3, 18.7, 18.8
"""
from datetime import datetime, timedelta, timezone

import pytest
from sqlalchemy import func, select

from app.core.security import hash_password
from app.models.complaint import Complaint
from app.models.hostel_allocation import HostelAllocation
from app.models.hostel_application import HostelApplication
from app.models.hostel_bed import HostelBed
from app.models.hostel_room import HostelRoom
from app.models.user import User
from conftest import TEST_PASSWORD, make_extra_student

DASHBOARD = "/api/v1/hostel/dashboard"
LIST = "/api/v1/hostel/applications"
BASE = datetime(2025, 1, 1, tzinfo=timezone.utc)
ADMIN = "hostel.admin@example.test"


def _item(app_id):
    return f"{LIST}/{app_id}"


def _sys_admin(db):
    db.add(
        User(
            email="sysadmin@example.test",
            password_hash=hash_password(TEST_PASSWORD),
            role="system_admin",
            full_name="Sys Admin",
        )
    )
    db.flush()
    return "sysadmin@example.test"


def _email_for(db, role):
    if role == "system_admin":
        return _sys_admin(db)
    return {"student": "student.a@example.test", "faculty": "faculty.a@example.test"}[role]


def _application(db, student, status="pending", minutes=0, reason=None):
    row = HostelApplication(
        student_id=student.id,
        status=status,
        submitted_at=BASE + timedelta(minutes=minutes),
        rejection_reason=reason,
    )
    db.add(row)
    db.flush()
    return row


def _allocation_count(db):
    return db.scalar(select(func.count(HostelAllocation.id)))


# --- authentication / authorization -------------------------------------------------
def test_admin_success_on_all_endpoints(client, db_session, users, auth_headers):
    app_row = _application(db_session, users["student_a"].student)
    h = auth_headers(ADMIN)
    assert client.get(DASHBOARD, headers=h).status_code == 200
    resp = client.get(LIST, headers=h)
    assert resp.status_code == 200
    assert [r["id"] for r in resp.json()] == [app_row.id]
    resp = client.patch(_item(app_row.id), json={"status": "approved"}, headers=h)
    assert resp.status_code == 200


def test_no_token_returns_401(client, db_session, users):
    app_row = _application(db_session, users["student_a"].student)
    assert client.get(DASHBOARD).status_code == 401
    assert client.get(LIST).status_code == 401
    assert client.patch(_item(app_row.id), json={"status": "approved"}).status_code == 401


@pytest.mark.parametrize("role", ["student", "faculty", "system_admin"])
def test_other_roles_return_403(client, db_session, users, auth_headers, role):
    app_row = _application(db_session, users["student_a"].student)
    h = auth_headers(_email_for(db_session, role))
    assert client.get(DASHBOARD, headers=h).status_code == 403
    assert client.get(LIST, headers=h).status_code == 403
    resp = client.patch(_item(app_row.id), json={"status": "approved"}, headers=h)
    assert resp.status_code == 403
    db_session.refresh(app_row)
    assert app_row.status == "pending"


# --- dashboard counts ---------------------------------------------------------------
def test_dashboard_counts(client, db_session, users, auth_headers):
    h = auth_headers(ADMIN)
    before = client.get(DASHBOARD, headers=h).json()
    sa, sb = users["student_a"].student, users["student_b"].student

    r1 = HostelRoom(room_number="T-101", capacity=2)
    r2 = HostelRoom(room_number="T-102", capacity=1)
    db_session.add_all([r1, r2])
    db_session.flush()
    beds = [
        HostelBed(room_id=r1.id, bed_label="A"),
        HostelBed(room_id=r1.id, bed_label="B"),
        HostelBed(room_id=r2.id, bed_label="A"),
    ]
    db_session.add_all(beds)
    db_session.flush()

    approved = _application(db_session, sa, "approved", 1)
    _application(db_session, make_extra_student(db_session), "pending", 2)
    _application(db_session, sb, "pending", 3)
    _application(db_session, sb, "rejected", 4, "No capacity")

    # beds[0] actively allocated, beds[1] has only an inactive allocation, beds[2] none
    db_session.add_all(
        [
            HostelAllocation(application_id=approved.id, bed_id=beds[0].id, active=True),
            HostelAllocation(application_id=approved.id, bed_id=beds[1].id, active=False),
        ]
    )
    db_session.add_all(
        [
            Complaint(student_id=sa.id, status="open", description="Leaking tap"),
            Complaint(student_id=sb.id, status="open", description="Broken fan"),
            Complaint(student_id=sa.id, status="in_progress", description="Noise"),
            Complaint(student_id=sb.id, status="resolved", description="Door lock"),
        ]
    )
    db_session.flush()

    after = client.get(DASHBOARD, headers=h).json()
    assert set(after) == {
        "total_rooms",
        "available_beds",
        "pending_applications",
        "open_complaints",
        "total_beds",
        "occupied_beds",
        "unavailable_beds",
        "in_progress_complaints",
        "approved_unallocated_applications",
    }
    assert after["total_rooms"] - before["total_rooms"] == 2
    # inactive allocation does not block bed; only beds[0] is occupied
    assert after["available_beds"] - before["available_beds"] == 2
    assert after["total_beds"] - before["total_beds"] == 3
    assert after["occupied_beds"] - before["occupied_beds"] == 1
    assert after["unavailable_beds"] - before["unavailable_beds"] == 0
    assert (
        after["total_beds"]
        == after["available_beds"] + after["occupied_beds"] + after["unavailable_beds"]
    )
    assert after["in_progress_complaints"] - before["in_progress_complaints"] == 1
    # the only approved application has an active allocation
    assert (
        after["approved_unallocated_applications"]
        - before["approved_unallocated_applications"]
        == 0
    )
    assert after["pending_applications"] - before["pending_applications"] == 2
    assert after["open_complaints"] - before["open_complaints"] == 2


# --- list ---------------------------------------------------------------------------
def test_list_invalid_status_query_returns_422(client, users, auth_headers):
    resp = client.get(LIST, params={"status": "bogus"}, headers=auth_headers(ADMIN))
    assert resp.status_code == 422


def test_list_filter_and_ordering(client, db_session, users, auth_headers):
    sa = users["student_a"].student
    old = _application(db_session, make_extra_student(db_session), "pending", 1)
    new = _application(db_session, sa, "pending", 2)
    rej = _application(db_session, sa, "rejected", 3, "Full")
    h = auth_headers(ADMIN)
    pending = client.get(LIST, params={"status": "pending"}, headers=h).json()
    assert [r["id"] for r in pending] == [new.id, old.id]
    assert [r["id"] for r in client.get(LIST, headers=h).json()] == [rej.id, new.id, old.id]
    assert set(pending[0]) == {
        "id",
        "student_full_name",
        "student_roll_number",
        "status",
        "rejection_reason",
        "submitted_at",
    }
    assert pending[0]["student_full_name"] == "Aisha Khan"
    assert pending[0]["student_roll_number"] == "TEST-001"


# --- review -------------------------------------------------------------------------
def test_approve_creates_no_allocation(client, db_session, users, auth_headers):
    app_row = _application(db_session, users["student_a"].student)
    before = _allocation_count(db_session)
    resp = client.patch(
        _item(app_row.id), json={"status": "approved"}, headers=auth_headers(ADMIN)
    )
    assert resp.status_code == 200
    body = resp.json()
    assert body["status"] == "approved"
    assert body["rejection_reason"] is None
    db_session.refresh(app_row)
    assert app_row.status == "approved"
    assert _allocation_count(db_session) == before


def test_reject_with_reason_stores_trimmed_reason(client, db_session, users, auth_headers):
    app_row = _application(db_session, users["student_a"].student)
    resp = client.patch(
        _item(app_row.id),
        json={"status": "rejected", "rejection_reason": "  No rooms left  "},
        headers=auth_headers(ADMIN),
    )
    assert resp.status_code == 200
    assert resp.json()["status"] == "rejected"
    assert resp.json()["rejection_reason"] == "No rooms left"
    db_session.refresh(app_row)
    assert app_row.rejection_reason == "No rooms left"


@pytest.mark.parametrize("payload", [{"status": "rejected"}, {"status": "rejected", "rejection_reason": "   "}])
def test_reject_without_reason_returns_422(client, db_session, users, auth_headers, payload):
    app_row = _application(db_session, users["student_a"].student)
    resp = client.patch(_item(app_row.id), json=payload, headers=auth_headers(ADMIN))
    assert resp.status_code == 422
    db_session.refresh(app_row)
    assert app_row.status == "pending"
    assert app_row.rejection_reason is None


@pytest.mark.parametrize("value", ["pending", "bogus"])
def test_invalid_status_returns_422(client, db_session, users, auth_headers, value):
    app_row = _application(db_session, users["student_a"].student)
    resp = client.patch(_item(app_row.id), json={"status": value}, headers=auth_headers(ADMIN))
    assert resp.status_code == 422
    db_session.refresh(app_row)
    assert app_row.status == "pending"


def test_unknown_id_returns_404(client, users, auth_headers):
    resp = client.patch(
        _item(999999), json={"status": "approved"}, headers=auth_headers(ADMIN)
    )
    assert resp.status_code == 404


@pytest.mark.parametrize("current", ["approved", "rejected"])
def test_already_reviewed_returns_409_and_row_unchanged(
    client, db_session, users, auth_headers, current
):
    app_row = _application(
        db_session, users["student_a"].student, current, reason="Full" if current == "rejected" else None
    )
    resp = client.patch(
        _item(app_row.id),
        json={"status": "rejected", "rejection_reason": "Changed mind"},
        headers=auth_headers(ADMIN),
    )
    assert resp.status_code == 409
    db_session.refresh(app_row)
    assert app_row.status == current
    assert app_row.rejection_reason == ("Full" if current == "rejected" else None)
