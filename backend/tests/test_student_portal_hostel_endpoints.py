"""Endpoint tests for the student hostel and complaint routes.

GET /students/me/hostel, POST /students/me/hostel/application,
GET and POST /students/me/complaints.

Validates: Requirements 9.1, 9.4-9.10, 10.3-10.5, 10.8, 10.9, 11.1, 11.5-11.9, 12.6, 12.7,
19.1-19.3, 19.5, 19.8-19.10
"""
from datetime import datetime, timedelta, timezone

import pytest
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError

from app.core.security import hash_password
from app.models.complaint import Complaint
from app.models.hostel_allocation import HostelAllocation
from app.models.hostel_application import HostelApplication
from app.models.hostel_bed import HostelBed
from app.models.hostel_room import HostelRoom
from app.models.user import User
from conftest import TEST_PASSWORD

HOSTEL = "/api/v1/students/me/hostel"
APPLY = "/api/v1/students/me/hostel/application"
COMPLAINTS = "/api/v1/students/me/complaints"
BASE = datetime(2025, 1, 1, tzinfo=timezone.utc)
STUDENT_A = "student.a@example.test"
STUDENT_B = "student.b@example.test"

# (method, url, json body)
ENDPOINTS = [
    ("GET", HOSTEL, None),
    ("POST", APPLY, {"preferred_room_type": "single"}),
    ("GET", COMPLAINTS, None),
    ("POST", COMPLAINTS, {"description": "Leaking tap"}),
]
IDS = ["get-hostel", "post-application", "get-complaints", "post-complaints"]


def _role_email(db, role):
    if role == "system_admin":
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
    return {"faculty": "faculty.a@example.test", "hostel_admin": "hostel.admin@example.test"}[role]


def _application(db, student, status="pending", reason=None, hours=0):
    row = HostelApplication(
        student_id=student.id,
        status=status,
        submitted_at=BASE + timedelta(hours=hours),
        rejection_reason=reason,
        preferred_room_type="double",
    )
    db.add(row)
    db.flush()
    return row


def _allocate(db, application, room_number, bed_label, active=True):
    room = HostelRoom(room_number=room_number, capacity=2)
    db.add(room)
    db.flush()
    bed = HostelBed(room_id=room.id, bed_label=bed_label)
    db.add(bed)
    db.flush()
    alloc = HostelAllocation(
        application_id=application.id, bed_id=bed.id, active=active, allocated_at=BASE
    )
    db.add(alloc)
    db.flush()
    return alloc


def _count_apps(db, student):
    return db.scalar(
        select(func.count()).select_from(HostelApplication).where(
            HostelApplication.student_id == student.id
        )
    )


def _headers(auth_headers, email=STUDENT_A):
    return auth_headers(email)


# --- authentication / authorization -------------------------------------------------
@pytest.mark.parametrize("method,url,body", ENDPOINTS, ids=IDS)
def test_student_success(client, users, auth_headers, method, url, body):
    resp = client.request(method, url, json=body, headers=auth_headers(STUDENT_A))
    if method == "GET":
        assert resp.status_code == 200
    elif url == APPLY:
        assert resp.status_code == 201
    else:
        # Complaint POST needs an Active_Allocation; without one it is a 409 (see below).
        assert resp.status_code == 409


@pytest.mark.parametrize("method,url,body", ENDPOINTS, ids=IDS)
def test_no_token_returns_401(client, users, method, url, body):
    assert client.request(method, url, json=body).status_code == 401


@pytest.mark.parametrize("method,url,body", ENDPOINTS, ids=IDS)
@pytest.mark.parametrize("role", ["faculty", "hostel_admin", "system_admin"])
def test_other_roles_return_403(client, db_session, users, auth_headers, method, url, body, role):
    email = _role_email(db_session, role)
    resp = client.request(method, url, json=body, headers=auth_headers(email))
    assert resp.status_code == 403


# --- hostel application -------------------------------------------------------------
def test_first_application_succeeds(client, db_session, users, auth_headers):
    resp = client.post(
        APPLY,
        json={"preferred_room_type": "single", "special_requirements": " Ground floor "},
        headers=_headers(auth_headers),
    )
    assert resp.status_code == 201, resp.text
    body = resp.json()
    assert body["status"] == "pending"
    assert body["preferred_room_type"] == "single"
    assert body["special_requirements"] == "Ground floor"
    assert _count_apps(db_session, users["student_a"].student) == 1


def test_second_application_while_pending_returns_409(client, db_session, users, auth_headers):
    h = _headers(auth_headers)
    assert client.post(APPLY, json={"preferred_room_type": "double"}, headers=h).status_code == 201
    resp = client.post(APPLY, json={"preferred_room_type": "double"}, headers=h)
    assert resp.status_code == 409
    assert _count_apps(db_session, users["student_a"].student) == 1


def test_application_after_approval_returns_409(client, db_session, users, auth_headers):
    _application(db_session, users["student_a"].student, "approved")
    resp = client.post(APPLY, json={"preferred_room_type": "double"}, headers=_headers(auth_headers))
    assert resp.status_code == 409
    assert _count_apps(db_session, users["student_a"].student) == 1


def test_application_after_rejection_succeeds(client, db_session, users, auth_headers):
    _application(db_session, users["student_a"].student, "rejected", reason="Incomplete")
    resp = client.post(APPLY, json={"preferred_room_type": "shared"}, headers=_headers(auth_headers))
    assert resp.status_code == 201, resp.text
    assert resp.json()["status"] == "pending"
    assert _count_apps(db_session, users["student_a"].student) == 2


def test_invalid_room_type_returns_422(client, db_session, users, auth_headers):
    resp = client.post(APPLY, json={"preferred_room_type": "penthouse"}, headers=_headers(auth_headers))
    assert resp.status_code == 422
    assert _count_apps(db_session, users["student_a"].student) == 0


def test_application_extra_status_field_returns_422(client, db_session, users, auth_headers):
    resp = client.post(
        APPLY,
        json={"preferred_room_type": "single", "status": "approved"},
        headers=_headers(auth_headers),
    )
    assert resp.status_code == 422
    assert _count_apps(db_session, users["student_a"].student) == 0


# --- hostel view --------------------------------------------------------------------
def test_hostel_view_without_application(client, users, auth_headers):
    body = client.get(HOSTEL, headers=_headers(auth_headers)).json()
    assert body["application"] is None
    assert body["allocation"] is None
    assert body["can_apply"] is True


def test_allocation_null_before_allocation(client, db_session, users, auth_headers):
    _application(db_session, users["student_a"].student, "approved")
    body = client.get(HOSTEL, headers=_headers(auth_headers)).json()
    assert body["application"]["status"] == "approved"
    assert body["allocation"] is None
    assert body["can_apply"] is False


def test_room_and_bed_shown_after_active_allocation(client, db_session, users, auth_headers):
    app_row = _application(db_session, users["student_a"].student, "approved")
    _allocate(db_session, app_row, "H-101", "B1")
    body = client.get(HOSTEL, headers=_headers(auth_headers)).json()
    assert body["allocation"]["room_number"] == "H-101"
    assert body["allocation"]["bed_label"] == "B1"


def test_allocation_null_when_not_active(client, db_session, users, auth_headers):
    app_row = _application(db_session, users["student_a"].student, "approved")
    _allocate(db_session, app_row, "H-102", "B2", active=False)
    body = client.get(HOSTEL, headers=_headers(auth_headers)).json()
    assert body["allocation"] is None


def test_remarks_only_when_rejected(client, db_session, users, auth_headers):
    student = users["student_a"].student
    rejected = _application(db_session, student, "rejected", reason="No capacity", hours=0)
    body = client.get(HOSTEL, headers=_headers(auth_headers)).json()
    assert body["application"]["id"] == rejected.id
    assert body["application"]["remarks"] == "No capacity"
    assert body["can_apply"] is True

    # A newer pending application carries no remarks even if a reason were stored.
    pending = _application(db_session, student, "pending", reason="stale", hours=5)
    body = client.get(HOSTEL, headers=_headers(auth_headers)).json()
    assert body["application"]["id"] == pending.id
    assert body["application"]["remarks"] is None


def test_remarks_null_for_approved(client, db_session, users, auth_headers):
    _application(db_session, users["student_a"].student, "approved", reason="ignored")
    body = client.get(HOSTEL, headers=_headers(auth_headers)).json()
    assert body["application"]["remarks"] is None


# --- complaints ---------------------------------------------------------------------
def _with_allocation(db, student, room="C-1", bed="B1"):
    app_row = _application(db, student, "approved")
    return _allocate(db, app_row, room, bed)


def test_complaint_success_with_active_allocation(client, db_session, users, auth_headers):
    _with_allocation(db_session, users["student_a"].student)
    h = _headers(auth_headers)
    resp = client.post(COMPLAINTS, json={"description": "  Broken window  "}, headers=h)
    assert resp.status_code == 201, resp.text
    body = resp.json()
    assert body["status"] == "open"
    assert body["description"] == "Broken window"
    listed = client.get(COMPLAINTS, headers=h).json()
    assert [c["id"] for c in listed] == [body["id"]]


def test_complaint_without_allocation_returns_409(client, db_session, users, auth_headers):
    resp = client.post(COMPLAINTS, json={"description": "Broken window"}, headers=_headers(auth_headers))
    assert resp.status_code == 409
    assert db_session.scalar(select(func.count()).select_from(Complaint)) == 0


def test_complaint_with_inactive_allocation_returns_409(client, db_session, users, auth_headers):
    app_row = _application(db_session, users["student_a"].student, "approved")
    _allocate(db_session, app_row, "C-2", "B2", active=False)
    resp = client.post(COMPLAINTS, json={"description": "Noise"}, headers=_headers(auth_headers))
    assert resp.status_code == 409


@pytest.mark.parametrize("description", ["", "   "])
def test_complaint_empty_description_returns_422(
    client, db_session, users, auth_headers, description
):
    _with_allocation(db_session, users["student_a"].student)
    resp = client.post(COMPLAINTS, json={"description": description}, headers=_headers(auth_headers))
    assert resp.status_code == 422


def test_complaint_extra_status_field_returns_422(client, db_session, users, auth_headers):
    _with_allocation(db_session, users["student_a"].student)
    resp = client.post(
        COMPLAINTS,
        json={"description": "Leak", "status": "resolved"},
        headers=_headers(auth_headers),
    )
    assert resp.status_code == 422
    assert db_session.scalar(select(func.count()).select_from(Complaint)) == 0


# --- concurrency: partial unique index ----------------------------------------------
@pytest.mark.parametrize("first,second", [("pending", "pending"), ("pending", "approved")])
def test_partial_unique_index_leaves_one_active_row(db_session, users, first, second):
    student = users["student_a"].student
    _application(db_session, student, first)
    with pytest.raises(IntegrityError):
        with db_session.begin_nested():
            db_session.add(
                HostelApplication(
                    student_id=student.id,
                    status=second,
                    submitted_at=BASE,
                    preferred_room_type="double",
                )
            )
            db_session.flush()
    active = db_session.scalar(
        select(func.count())
        .select_from(HostelApplication)
        .where(
            HostelApplication.student_id == student.id,
            HostelApplication.status.in_(["pending", "approved"]),
        )
    )
    assert active == 1


# --- isolation ----------------------------------------------------------------------
def test_students_only_see_their_own_records(client, db_session, users, auth_headers):
    a, b = users["student_a"].student, users["student_b"].student
    alloc_a = _allocate(db_session, _application(db_session, a, "approved"), "ISO-A", "BA")
    alloc_b = _allocate(db_session, _application(db_session, b, "approved"), "ISO-B", "BB")
    for student, desc in ((a, "complaint of A"), (b, "complaint of B")):
        db_session.add(Complaint(student_id=student.id, description=desc))
    db_session.flush()
    assert alloc_a.id != alloc_b.id

    for email, room, bed, desc, other in (
        (STUDENT_A, "ISO-A", "BA", "complaint of A", "B"),
        (STUDENT_B, "ISO-B", "BB", "complaint of B", "A"),
    ):
        h = auth_headers(email)
        hostel = client.get(HOSTEL, headers=h).json()
        assert hostel["allocation"]["room_number"] == room
        assert hostel["allocation"]["bed_label"] == bed
        listed = client.get(COMPLAINTS, headers=h).json()
        assert [c["description"] for c in listed] == [desc]
        assert f"ISO-{other}" not in str(hostel)
