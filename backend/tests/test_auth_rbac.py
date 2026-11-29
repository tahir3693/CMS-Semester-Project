"""Required access-control tests (Requirement 6)."""
import pytest

TEST_PASSWORD = "Passw0rd!demo"  # must match tests/conftest.py

PROTECTED = ["/api/v1/students/me", "/api/v1/faculty/me", "/api/v1/hostel/me"]


@pytest.mark.parametrize("path", PROTECTED)
def test_no_token_returns_401(client, path):
    assert client.get(path).status_code == 401


@pytest.mark.parametrize("path", ["/api/v1/faculty/me", "/api/v1/hostel/me"])
def test_student_token_forbidden_on_other_portals(client, users, auth_headers, path):
    headers = auth_headers(users["student_a"].email)
    assert client.get(path, headers=headers).status_code == 403


def test_login_success_returns_token_and_role(client, users):
    for user in users.values():
        resp = client.post(
            "/api/v1/auth/login", json={"email": user.email, "password": TEST_PASSWORD}
        )
        assert resp.status_code == 200
        body = resp.json()
        assert body["role"] == user.role
        assert body["access_token"]
        assert "password_hash" not in resp.text


def test_login_invalid_returns_401(client, users):
    bad_pw = client.post(
        "/api/v1/auth/login", json={"email": users["student_a"].email, "password": "wrong"}
    )
    unknown = client.post(
        "/api/v1/auth/login", json={"email": "nobody@example.test", "password": "wrong"}
    )
    assert bad_pw.status_code == unknown.status_code == 401
    assert bad_pw.json() == unknown.json()


def test_students_me_returns_own_profile(client, users, auth_headers):
    for key in ("student_a", "student_b"):
        resp = client.get("/api/v1/students/me", headers=auth_headers(users[key].email))
        assert resp.status_code == 200
        body = resp.json()
        assert body["email"] == users[key].email
        assert body["user_id"] == users[key].id
        assert body["roll_number"] == users[key].student.roll_number
        assert "password_hash" not in body


def test_student_cannot_read_other_student_via_path_query_or_body(client, users, auth_headers):
    a_headers = auth_headers(users["student_a"].email)
    b = users["student_b"]
    # Client-supplied identifiers of student B must be ignored or rejected.
    responses = [
        client.get(f"/api/v1/students/me/{b.student.id}", headers=a_headers),
        client.get(
            "/api/v1/students/me",
            params={"id": b.student.id, "student_id": b.student.id, "user_id": b.id},
            headers=a_headers,
        ),
        client.request(
            "GET",
            "/api/v1/students/me",
            json={"id": b.student.id, "student_id": b.student.id, "user_id": b.id},
            headers=a_headers,
        ),
    ]
    for resp in responses:
        if resp.status_code == 200:
            body = resp.json()
            assert body["email"] == users["student_a"].email
            assert body["email"] != b.email
            assert body["roll_number"] != b.student.roll_number
        else:
            assert resp.status_code in (403, 404, 405, 422)
            assert b.email not in resp.text and b.student.roll_number not in resp.text


def test_faculty_and_hostel_placeholders_reachable_by_own_role_only(client, users, auth_headers):
    faculty = auth_headers(users["faculty"].email)
    hostel = auth_headers(users["hostel_admin"].email)
    assert client.get("/api/v1/faculty/me", headers=faculty).status_code == 200
    assert client.get("/api/v1/hostel/me", headers=hostel).status_code == 200
    assert client.get("/api/v1/hostel/me", headers=faculty).status_code == 403
    assert client.get("/api/v1/faculty/me", headers=hostel).status_code == 403
    assert client.get("/api/v1/students/me", headers=faculty).status_code == 403
    assert client.get("/api/v1/students/me", headers=hostel).status_code == 403
