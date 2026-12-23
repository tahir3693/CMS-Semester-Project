"""Allocation unit and concurrency tests for POST /api/v1/hostel/allocations.

Unit tests run inside the per-test rollback transaction (``db_session``).
Concurrency tests need independent sessions that really commit, so they use
their own committed fixtures on ``api_engine`` and clean up after themselves.

Validates: Requirements 14.1, 14.2, 14.3, 14.4, 14.5, 14.8
Property 19 validates: Requirements 7.12, 7.13
"""
import threading
import uuid
from concurrent.futures import ThreadPoolExecutor

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.models.hostel_allocation import HostelAllocation
from app.models.hostel_application import HostelApplication
from app.models.hostel_bed import HostelBed
from app.models.hostel_room import HostelRoom
from app.models.student import Student
from app.models.user import User
from app.services import hostel as hostel_service

from conftest import TEST_PASSWORD, make_extra_student

ALLOC = "/api/v1/hostel/allocations"
ADMIN = "hostel.admin@example.test"
UNKNOWN_ID = 999999
CONCURRENCY_ITERATIONS = 5


# --- helpers for the rollback-session unit tests ------------------------------------
@pytest.fixture
def headers(users, auth_headers):
    return auth_headers(ADMIN)


def _room(db, capacity=2, n_beds=2, number=None):
    room = HostelRoom(
        building="Block-T",
        room_number=number or f"T-{uuid.uuid4().hex[:8]}",
        capacity=capacity,
    )
    db.add(room)
    db.flush()
    beds = [HostelBed(room_id=room.id, bed_label=chr(65 + i)) for i in range(n_beds)]
    db.add_all(beds)
    db.flush()
    return room, beds


def _application(db, status="approved"):
    student = make_extra_student(db)
    app_row = HostelApplication(student_id=student.id, status=status)
    db.add(app_row)
    db.flush()
    return app_row


def _active_count(db, **filters):
    stmt = select(func.count(HostelAllocation.id)).where(HostelAllocation.active.is_(True))
    for key, value in filters.items():
        stmt = stmt.where(getattr(HostelAllocation, key) == value)
    return db.scalar(stmt)


def _post(client, headers, application_id, bed_id):
    return client.post(
        ALLOC, json={"application_id": application_id, "bed_id": bed_id}, headers=headers
    )


# --- success and conflicts (14.1-14.5) ----------------------------------------------
def test_allocate_approved_application_to_available_bed(client, db_session, headers):
    _, beds = _room(db_session)
    application = _application(db_session)
    db_session.commit()
    resp = _post(client, headers, application.id, beds[0].id)
    assert resp.status_code == 201, resp.text
    body = resp.json()
    assert body["application_id"] == application.id
    assert body["bed_id"] == beds[0].id
    assert body["active"] is True


def test_double_allocation_of_one_bed_returns_409(client, db_session, headers):
    _, beds = _room(db_session, capacity=2)
    first = _application(db_session)
    second = _application(db_session)
    db_session.commit()
    assert _post(client, headers, first.id, beds[0].id).status_code == 201
    assert _post(client, headers, second.id, beds[0].id).status_code == 409
    assert _active_count(db_session, bed_id=beds[0].id) == 1


def test_over_capacity_allocation_returns_409(client, db_session, headers):
    # More beds than capacity can only be built directly; the service must still refuse.
    room, beds = _room(db_session, capacity=1, n_beds=2)
    first = _application(db_session)
    second = _application(db_session)
    db_session.commit()
    assert _post(client, headers, first.id, beds[0].id).status_code == 201
    assert _post(client, headers, second.id, beds[1].id).status_code == 409
    occupancy = hostel_service._room_occupancy(db_session, room.id)
    assert occupancy == room.capacity == 1


def test_same_application_to_second_bed_returns_409(client, db_session, headers):
    _, beds = _room(db_session, capacity=2)
    application = _application(db_session)
    db_session.commit()
    assert _post(client, headers, application.id, beds[0].id).status_code == 201
    assert _post(client, headers, application.id, beds[1].id).status_code == 409
    assert _active_count(db_session, application_id=application.id) == 1


@pytest.mark.parametrize("status", ["pending", "rejected"])
def test_non_approved_application_returns_409(client, db_session, headers, status):
    _, beds = _room(db_session)
    application = _application(db_session, status=status)
    db_session.commit()
    assert _post(client, headers, application.id, beds[0].id).status_code == 409
    assert _active_count(db_session, application_id=application.id) == 0


def test_unavailable_bed_returns_409(client, db_session, headers):
    _, beds = _room(db_session)
    beds[0].is_unavailable = True
    application = _application(db_session)
    db_session.commit()
    assert _post(client, headers, application.id, beds[0].id).status_code == 409
    assert _active_count(db_session, bed_id=beds[0].id) == 0


def test_released_bed_can_be_allocated_again(client, db_session, headers):
    _, beds = _room(db_session, capacity=1, n_beds=1)
    first = _application(db_session)
    second = _application(db_session)
    db_session.commit()
    created = _post(client, headers, first.id, beds[0].id).json()
    released = client.patch(f"{ALLOC}/{created['id']}", json={"active": False}, headers=headers)
    assert released.status_code == 200
    assert _post(client, headers, second.id, beds[0].id).status_code == 201


# --- 404 / 422 / auth (14.8) ----------------------------------------------------------
def test_unknown_bed_returns_404(client, db_session, headers):
    application = _application(db_session)
    db_session.commit()
    assert _post(client, headers, application.id, UNKNOWN_ID).status_code == 404


def test_unknown_application_returns_404(client, db_session, headers):
    _, beds = _room(db_session)
    db_session.commit()
    assert _post(client, headers, UNKNOWN_ID, beds[0].id).status_code == 404
    assert _active_count(db_session, bed_id=beds[0].id) == 0


@pytest.mark.parametrize(
    "payload",
    [
        {},
        {"application_id": 1},
        {"bed_id": 1},
        {"application_id": "abc", "bed_id": 1},
        {"application_id": 1, "bed_id": None},
        {"application_id": 1, "bed_id": 1, "active": False},
    ],
)
def test_invalid_payload_returns_422(client, headers, payload):
    assert client.post(ALLOC, json=payload, headers=headers).status_code == 422


def test_student_cannot_allocate(client, users, auth_headers):
    resp = client.post(
        ALLOC,
        json={"application_id": 1, "bed_id": 1},
        headers=auth_headers("student.a@example.test"),
    )
    assert resp.status_code == 403
    assert client.post(ALLOC, json={"application_id": 1, "bed_id": 1}).status_code == 401


# --- rollback on insert failure --------------------------------------------------------
def test_insert_failure_rolls_back_and_leaves_no_allocation(db_session, users, monkeypatch):
    _, beds = _room(db_session)
    application = _application(db_session)
    db_session.commit()
    bed_id, application_id = beds[0].id, application.id

    def failing_flush(*args, **kwargs):
        raise RuntimeError("simulated insert failure")

    monkeypatch.setattr(db_session, "flush", failing_flush)
    with pytest.raises(RuntimeError):
        hostel_service.allocate_bed(db_session, application_id, bed_id)
    monkeypatch.undo()

    assert _active_count(db_session) == 0
    # The session is usable again and the same allocation now succeeds.
    assert hostel_service.allocate_bed(db_session, application_id, bed_id)["active"] is True


def test_integrity_error_on_insert_returns_409(db_session, users, monkeypatch):
    _, beds = _room(db_session)
    application = _application(db_session)
    db_session.commit()
    bed_id, application_id = beds[0].id, application.id

    def failing_flush(*args, **kwargs):
        raise IntegrityError("INSERT", {}, Exception("duplicate"))

    monkeypatch.setattr(db_session, "flush", failing_flush)
    with pytest.raises(hostel_service.HTTPException) as exc:
        hostel_service.allocate_bed(db_session, application_id, bed_id)
    monkeypatch.undo()

    assert exc.value.status_code == 409
    assert _active_count(db_session) == 0


# --- concurrency (Property 19) ---------------------------------------------------------
@pytest.fixture
def committed(api_engine):
    """Factory for really-committed fixture rows plus an admin token; cleaned up after."""
    from app.core.security import hash_password
    from app.database import get_db
    from app.main import app

    created = {"users": [], "students": [], "apps": [], "rooms": []}

    def _session():
        return Session(bind=api_engine, autoflush=False, expire_on_commit=False)

    def _override_get_db():
        db = _session()
        try:
            yield db
        finally:
            db.close()

    tag = uuid.uuid4().hex[:8]
    with _session() as db:
        admin = User(
            email=f"alloc.admin.{tag}@example.test",
            password_hash=hash_password(TEST_PASSWORD),
            role="hostel_admin",
            full_name="Concurrency Admin",
        )
        db.add(admin)
        db.commit()
        created["users"].append(admin.id)
        admin_email = admin.email

    app.dependency_overrides[get_db] = _override_get_db

    class Env:
        session = staticmethod(_session)

        def room(self, capacity, n_beds):
            with _session() as db:
                room = HostelRoom(
                    building="Block-C", room_number=f"C-{uuid.uuid4().hex[:8]}", capacity=capacity
                )
                db.add(room)
                db.flush()
                beds = [HostelBed(room_id=room.id, bed_label=chr(65 + i)) for i in range(n_beds)]
                db.add_all(beds)
                db.commit()
                created["rooms"].append(room.id)
                return [b.id for b in beds]

        def application(self):
            with _session() as db:
                n = uuid.uuid4().hex[:10]
                user = User(
                    email=f"alloc.student.{n}@example.test",
                    password_hash="not-a-real-hash",
                    role="student",
                    full_name="Concurrent Student",
                )
                db.add(user)
                db.flush()
                student = Student(user_id=user.id, roll_number=f"C-{n}", program="BSSE")
                db.add(student)
                db.flush()
                application = HostelApplication(student_id=student.id, status="approved")
                db.add(application)
                db.commit()
                created["users"].append(user.id)
                created["students"].append(student.id)
                created["apps"].append(application.id)
                return application.id

        def active_count(self, **filters):
            with _session() as db:
                return _active_count(db, **filters)

        def race(self, payloads):
            """POST all payloads at once from separate threads; return status codes."""
            barrier = threading.Barrier(len(payloads))

            def worker(payload):
                with TestClient(app) as c:
                    barrier.wait(timeout=30)
                    return c.post(ALLOC, json=payload, headers=self.headers).status_code

            with ThreadPoolExecutor(max_workers=len(payloads)) as pool:
                return list(pool.map(worker, payloads))

    env = Env()
    with TestClient(app) as c:
        resp = c.post("/api/v1/auth/login", json={"email": admin_email, "password": TEST_PASSWORD})
        assert resp.status_code == 200, resp.text
        env.headers = {"Authorization": f"Bearer {resp.json()['access_token']}"}

    try:
        yield env
    finally:
        app.dependency_overrides.pop(get_db, None)
        with _session() as db:
            if created["apps"]:
                db.query(HostelAllocation).filter(
                    HostelAllocation.application_id.in_(created["apps"])
                ).delete(synchronize_session=False)
                db.query(HostelApplication).filter(
                    HostelApplication.id.in_(created["apps"])
                ).delete(synchronize_session=False)
            if created["rooms"]:
                db.query(HostelBed).filter(HostelBed.room_id.in_(created["rooms"])).delete(
                    synchronize_session=False
                )
                db.query(HostelRoom).filter(HostelRoom.id.in_(created["rooms"])).delete(
                    synchronize_session=False
                )
            if created["students"]:
                db.query(Student).filter(Student.id.in_(created["students"])).delete(
                    synchronize_session=False
                )
            db.query(User).filter(User.id.in_(created["users"])).delete(
                synchronize_session=False
            )
            db.commit()


def _one_winner(statuses):
    assert sorted(statuses) == [201, 409], statuses


def test_property_19_two_applications_one_bed_single_winner(committed):
    """Property 19: distinct applications racing for one bed yield one winner.

    **Validates: Requirements 7.12, 7.13**
    """
    for _ in range(CONCURRENCY_ITERATIONS):
        bed_id = committed.room(capacity=2, n_beds=1)[0]
        apps = [committed.application(), committed.application()]
        statuses = committed.race([{"application_id": a, "bed_id": bed_id} for a in apps])
        _one_winner(statuses)
        assert committed.active_count(bed_id=bed_id) == 1


def test_property_19_one_application_two_beds_single_winner(committed):
    """Property 19: one application racing for two beds (same or different rooms).

    **Validates: Requirements 7.12, 7.13**
    """
    for i in range(CONCURRENCY_ITERATIONS):
        if i % 2 == 0:
            beds = committed.room(capacity=2, n_beds=2)
        else:
            beds = committed.room(capacity=1, n_beds=1) + committed.room(capacity=1, n_beds=1)
        application = committed.application()
        statuses = committed.race([{"application_id": application, "bed_id": b} for b in beds])
        _one_winner(statuses)
        assert committed.active_count(application_id=application) == 1


def test_property_19_room_capacity_never_exceeded(committed):
    """Two applications, two beds, capacity 1: only one fits.

    **Validates: Requirements 7.12, 7.13**
    """
    for _ in range(CONCURRENCY_ITERATIONS):
        beds = committed.room(capacity=1, n_beds=2)
        apps = [committed.application(), committed.application()]
        statuses = committed.race(
            [{"application_id": a, "bed_id": b} for a, b in zip(apps, beds)]
        )
        _one_winner(statuses)
        with committed.session() as db:
            occupancy = db.scalar(
                select(func.count(HostelAllocation.id))
                .join(HostelBed, HostelBed.id == HostelAllocation.bed_id)
                .where(HostelBed.id.in_(beds), HostelAllocation.active.is_(True))
            )
        assert occupancy == 1
