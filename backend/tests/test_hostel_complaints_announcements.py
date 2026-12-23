"""Smoke tests for hostel complaint and announcement endpoints.

Validates: Requirements 9.4, 9.12, 9.13, 9.14, 10.3, 10.4
"""
import pytest

from app.main import app
from app.models.complaint import Complaint

BASE = "/api/v1/hostel"
ADMIN = "hostel.admin@example.test"
UNKNOWN_ID = 999999


@pytest.fixture
def headers(users, auth_headers):
    return auth_headers(ADMIN)


def _complaint(db_session, users, status="open"):
    c = Complaint(student_id=users["student_a"].student.id, status=status, description="Leaking tap")
    db_session.add(c)
    db_session.commit()
    return c


def test_routes_registered():
    spec = app.openapi()["paths"]
    assert "get" in spec[f"{BASE}/complaints"]
    assert "patch" in spec[f"{BASE}/complaints/{{complaint_id}}"]
    assert {"get", "post"} <= set(spec[f"{BASE}/announcements"])


def test_complaints_list_and_invalid_filter(client, db_session, users, headers):
    c = _complaint(db_session, users)
    resp = client.get(f"{BASE}/complaints?status=open", headers=headers)
    assert resp.status_code == 200
    assert c.id in [row["id"] for row in resp.json()]
    assert client.get(f"{BASE}/complaints?status=bogus", headers=headers).status_code == 422


def test_complaint_patch_errors(client, db_session, users, headers):
    c = _complaint(db_session, users)
    assert client.patch(f"{BASE}/complaints/{UNKNOWN_ID}", json={"status": "resolved"}, headers=headers).status_code == 404
    assert client.patch(f"{BASE}/complaints/{c.id}", json={}, headers=headers).status_code == 422


def test_complaint_assign_clear_and_resolve(client, db_session, users, headers):
    c = _complaint(db_session, users)
    admin_id = users["hostel_admin"].id
    url = f"{BASE}/complaints/{c.id}"

    r = client.patch(url, json={"assigned_to_user_id": admin_id, "status": "in_progress"}, headers=headers)
    assert r.status_code == 200, r.text
    assert r.json()["assigned_to"]["id"] == admin_id
    assert r.json()["status"] == "in_progress"

    r = client.patch(url, json={"assigned_to_user_id": None}, headers=headers)
    assert r.status_code == 200 and r.json()["assigned_to"] is None

    r = client.patch(url, json={"assigned_to_user_id": users["student_a"].id}, headers=headers)
    assert r.status_code == 422

    r = client.patch(url, json={"status": "in_progress"}, headers=headers)
    assert r.status_code == 422

    r = client.patch(url, json={"status": "resolved", "resolution_note": "Fixed"}, headers=headers)
    assert r.status_code == 200
    assert r.json()["resolved_at"] is not None and r.json()["resolution_note"] == "Fixed"

    for body in ({"status": "resolved"}, {"status": "in_progress"}):
        assert client.patch(url, json=body, headers=headers).status_code == 409


def test_announcements_create_list_and_visible_to_student(client, users, headers, auth_headers):
    resp = client.post(f"{BASE}/announcements", json={"title": " Notice ", "body": "Water cut"}, headers=headers)
    assert resp.status_code == 201, resp.text
    assert resp.json()["title"] == "Notice"
    new_id = resp.json()["id"]

    listed = client.get(f"{BASE}/announcements", headers=headers).json()
    assert new_id in [a["id"] for a in listed]

    for bad in ({"title": "  ", "body": "x"}, {"title": "x", "body": ""}, {"title": "x" * 201, "body": "x"}):
        assert client.post(f"{BASE}/announcements", json=bad, headers=headers).status_code == 422

    student = client.get("/api/v1/students/me/announcements", headers=auth_headers("student.a@example.test"))
    assert student.status_code == 200
    assert new_id in [a["id"] for a in student.json()]


def test_non_admin_forbidden(client, users, auth_headers):
    h = auth_headers("student.a@example.test")
    assert client.get(f"{BASE}/complaints", headers=h).status_code == 403
    assert client.get(f"{BASE}/announcements", headers=h).status_code == 403
