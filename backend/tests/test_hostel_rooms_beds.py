"""Edge-case tests for hostel room and bed endpoints.

Validates: Requirements 3.6, 3.7, 4.6, 4.7, 5.7, 14.8
"""
import pytest

from app.models.hostel_allocation import HostelAllocation
from app.models.hostel_application import HostelApplication
from app.models.hostel_bed import HostelBed
from app.models.hostel_room import HostelRoom

ROOMS = "/api/v1/hostel/rooms"
BEDS = "/api/v1/hostel/beds"
ADMIN = "hostel.admin@example.test"
UNKNOWN_ID = 999999


@pytest.fixture
def headers(users, auth_headers):
    return auth_headers(ADMIN)


def _room(client, headers, number, capacity=2, building="Block-E"):
    resp = client.post(
        ROOMS,
        json={"building": building, "room_number": number, "capacity": capacity},
        headers=headers,
    )
    assert resp.status_code == 201, resp.text
    return resp.json()


def _bed(client, headers, room_id, label):
    resp = client.post(f"{ROOMS}/{room_id}/beds", json={"bed_label": label}, headers=headers)
    assert resp.status_code == 201, resp.text
    return resp.json()


# --- 404 for unknown room / bed (3.6, 4.6, 5.8) -------------------------------------
def test_get_unknown_room_returns_404(client, headers):
    assert client.get(f"{ROOMS}/{UNKNOWN_ID}", headers=headers).status_code == 404


def test_patch_unknown_room_returns_404(client, headers):
    resp = client.patch(f"{ROOMS}/{UNKNOWN_ID}", json={"capacity": 3}, headers=headers)
    assert resp.status_code == 404


def test_create_bed_in_unknown_room_returns_404(client, headers):
    resp = client.post(f"{ROOMS}/{UNKNOWN_ID}/beds", json={"bed_label": "A"}, headers=headers)
    assert resp.status_code == 404


def test_patch_unknown_bed_returns_404(client, headers):
    resp = client.patch(f"{BEDS}/{UNKNOWN_ID}", json={"is_unavailable": True}, headers=headers)
    assert resp.status_code == 404


# --- empty PATCH body -> 422 (3.7, 4.7) ---------------------------------------------
def test_empty_room_patch_returns_422_and_room_unchanged(client, headers):
    room = _room(client, headers, "E-101")
    resp = client.patch(f"{ROOMS}/{room['id']}", json={}, headers=headers)
    assert resp.status_code == 422
    fetched = client.get(f"{ROOMS}/{room['id']}", headers=headers).json()
    for field in ("building", "room_number", "capacity"):
        assert fetched[field] == room[field]


def test_empty_bed_patch_returns_422_and_bed_unchanged(client, headers):
    room = _room(client, headers, "E-102")
    bed = _bed(client, headers, room["id"], "A")
    resp = client.patch(f"{BEDS}/{bed['id']}", json={}, headers=headers)
    assert resp.status_code == 422
    fetched = client.get(f"{ROOMS}/{room['id']}", headers=headers).json()["beds"][0]
    assert fetched["bed_label"] == "A"
    assert fetched["is_unavailable"] is False


# --- invalid bed_status filter -> 422 (5.7) -----------------------------------------
@pytest.mark.parametrize("value", ["bogus", "free", "AVAILABLE", ""])
def test_invalid_bed_status_filter_returns_422(client, headers, value):
    resp = client.get(ROOMS, params={"bed_status": value}, headers=headers)
    assert resp.status_code == 422


# --- 409 cases (3.2, 3.4, 3.5, 4.2, 4.3, 4.5) ---------------------------------------
def test_duplicate_room_number_returns_409(client, headers):
    _room(client, headers, "E-201")
    resp = client.post(
        ROOMS,
        json={"building": "Block-F", "room_number": "E-201", "capacity": 2},
        headers=headers,
    )
    assert resp.status_code == 409


def test_capacity_below_bed_count_returns_409_and_room_unchanged(client, headers):
    room = _room(client, headers, "E-202", capacity=3)
    _bed(client, headers, room["id"], "A")
    _bed(client, headers, room["id"], "B")
    resp = client.patch(f"{ROOMS}/{room['id']}", json={"capacity": 1}, headers=headers)
    assert resp.status_code == 409
    assert client.get(f"{ROOMS}/{room['id']}", headers=headers).json()["capacity"] == 3


def test_capacity_below_occupancy_returns_409(client, db_session, users, headers):
    room = HostelRoom(room_number="E-203", capacity=2)
    db_session.add(room)
    db_session.flush()
    beds = [HostelBed(room_id=room.id, bed_label=label) for label in ("A", "B")]
    db_session.add_all(beds)
    db_session.flush()
    for bed, student in zip(beds, (users["student_a"].student, users["student_b"].student)):
        app_row = HostelApplication(student_id=student.id, status="approved")
        db_session.add(app_row)
        db_session.flush()
        db_session.add(HostelAllocation(application_id=app_row.id, bed_id=bed.id, active=True))
    db_session.flush()

    resp = client.patch(f"{ROOMS}/{room.id}", json={"capacity": 1}, headers=headers)
    assert resp.status_code == 409
    assert client.get(f"{ROOMS}/{room.id}", headers=headers).json()["capacity"] == 2


def test_create_bed_in_full_room_returns_409(client, headers):
    room = _room(client, headers, "E-204", capacity=1)
    _bed(client, headers, room["id"], "A")
    resp = client.post(f"{ROOMS}/{room['id']}/beds", json={"bed_label": "B"}, headers=headers)
    assert resp.status_code == 409


def test_duplicate_bed_label_in_room_returns_409(client, headers):
    room = _room(client, headers, "E-205", capacity=3)
    _bed(client, headers, room["id"], "A")
    resp = client.post(f"{ROOMS}/{room['id']}/beds", json={"bed_label": "A"}, headers=headers)
    assert resp.status_code == 409


def test_mark_allocated_bed_unavailable_returns_409(client, db_session, users, headers):
    room = HostelRoom(room_number="E-206", capacity=1)
    db_session.add(room)
    db_session.flush()
    bed = HostelBed(room_id=room.id, bed_label="A")
    db_session.add(bed)
    app_row = HostelApplication(student_id=users["student_a"].student.id, status="approved")
    db_session.add(app_row)
    db_session.flush()
    db_session.add(HostelAllocation(application_id=app_row.id, bed_id=bed.id, active=True))
    db_session.flush()

    resp = client.patch(f"{BEDS}/{bed.id}", json={"is_unavailable": True}, headers=headers)
    assert resp.status_code == 409
    beds = client.get(f"{ROOMS}/{room.id}", headers=headers).json()["beds"]
    assert beds[0]["is_unavailable"] is False
    assert beds[0]["status"] == "occupied"
