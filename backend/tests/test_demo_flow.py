"""Walk the 8 steps of docs/demo-script.md through the API on freshly seeded data.

Runs inside the rolled-back ``db_session`` with the ``fake_gemini`` double, so
nothing persists and Gemini is never called.

Validates: Requirements 8.3, 8.6
"""
import sys
from datetime import date, timedelta
from decimal import Decimal
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import seed as seed_module  # noqa: E402

API = "/api/v1"
STUDENT6 = seed_module.DEMO_APPLICANT_EMAIL
HOSTEL = "hostel@cms.example.test"
FACULTY = seed_module.DEMO_FACULTY_EMAIL
SEED_DAYS = {date(2026, 9, 1) + timedelta(days=d) for d in range(10)}


@pytest.fixture
def seeded(db_session):
    seed_module.seed(db_session)
    return db_session


@pytest.fixture
def login(client):
    def _login(email, password):
        resp = client.post(f"{API}/auth/login", json={"email": email, "password": password})
        assert resp.status_code == 200, resp.text
        return {"Authorization": f"Bearer {resp.json()['access_token']}"}

    return _login


def _passwords():
    return {email: pw for _, email, pw, _ in seed_module.DEMO_ACCOUNTS} | {
        STUDENT6: seed_module.STUDENT_PASSWORD
    }


def test_demo_script_end_to_end(seeded, client, fake_gemini, login):
    pw = _passwords()
    student = login(STUDENT6, pw[STUDENT6])
    hostel = login(HOSTEL, pw[HOSTEL])
    faculty = login(FACULTY, pw[FACULTY])

    # Preconditions: student6 has no application, so they can apply.
    r = client.get(f"{API}/students/me/hostel", headers=student)
    assert r.status_code == 200
    assert r.json()["application"] is None and r.json()["can_apply"] is True

    # Step 1: student applies (double room).
    r = client.post(
        f"{API}/students/me/hostel/application",
        json={"preferred_room_type": "double"},
        headers=student,
    )
    assert r.status_code == 201, r.text
    assert r.json()["status"] == "pending"
    assert r.json()["preferred_room_type"] == "double"
    r = client.get(f"{API}/students/me/hostel", headers=student)
    assert r.json()["application"]["status"] == "pending"
    assert r.json()["can_apply"] is False

    # Step 2: hostel admin approves Farhan's pending application only.
    r = client.get(f"{API}/hostel/applications", params={"status": "pending"}, headers=hostel)
    assert r.status_code == 200
    pending = {a["student_roll_number"]: a for a in r.json()}
    assert "24-BSSE-006" in pending and "24-BSSE-002" in pending
    app_id = pending["24-BSSE-006"]["id"]
    r = client.patch(
        f"{API}/hostel/applications/{app_id}", json={"status": "approved"}, headers=hostel
    )
    assert r.status_code == 200, r.text
    assert r.json()["status"] == "approved"

    # Step 3: allocate A-101 Bed-2.
    r = client.get(f"{API}/hostel/rooms", headers=hostel)
    assert r.status_code == 200
    room = next(x for x in r.json() if x["room_number"] == "A-101")
    assert room["building"] == "Block A"
    bed = next(b for b in room["beds"] if b["bed_label"] == "Bed-2")
    assert bed["status"] == "available"
    r = client.post(
        f"{API}/hostel/allocations",
        json={"application_id": app_id, "bed_id": bed["id"]},
        headers=hostel,
    )
    assert r.status_code == 201, r.text
    body = r.json()
    assert (body["room_building"], body["room_number"], body["bed_label"]) == (
        "Block A", "A-101", "Bed-2",
    )
    r = client.get(f"{API}/hostel/allocations", headers=hostel)
    assert any(a["student_roll_number"] == "24-BSSE-006" and a["active"] for a in r.json())

    # Step 4: student sees the allocated room.
    r = client.get(f"{API}/students/me/hostel", headers=student)
    assert r.status_code == 200
    assert r.json()["application"]["status"] == "approved"
    assert r.json()["allocation"]["room_number"] == "A-101"
    assert r.json()["allocation"]["bed_label"] == "Bed-2"

    # Attendance before step 5 (doc step 7 seeded percentages).
    r = client.get(f"{API}/students/me/attendance", headers=student)
    assert r.status_code == 200
    before = {c["course_code"]: c for c in r.json()["courses"]}
    expected_before = {"CS101": 80, "CS201": 70, "CS301": 70, "CS401": 60, "CS501": 70}
    assert {k: float(v["attendance_percentage"]) for k, v in before.items()} == {
        k: float(v) for k, v in expected_before.items()
    }

    # Step 5: faculty marks attendance for CS101 today (Farhan absent).
    r = client.get(f"{API}/faculty/me/courses", headers=faculty)
    assert r.status_code == 200
    courses = {c["code"]: c for c in r.json()}
    assert {"CS101", "CS201"} <= set(courses)
    cs101 = courses["CS101"]["id"]
    today = date.today()
    r = client.get(
        f"{API}/courses/{cs101}/attendance", params={"date": today.isoformat()}, headers=faculty
    )
    assert r.status_code == 200, r.text
    roster = r.json()["students"]
    assert len(roster) == 10
    farhan = next(s for s in roster if s["roll_number"] == "24-BSSE-006")
    records = [
        {"student_id": s["student_id"], "status": "absent" if s is farhan else "present"}
        for s in roster
    ]
    r = client.post(
        f"{API}/courses/{cs101}/attendance",
        json={"attendance_date": today.isoformat(), "records": records},
        headers=faculty,
    )
    assert r.status_code == 200, r.text
    r = client.get(f"{API}/courses/{cs101}/attendance/dates", headers=faculty)
    assert today.isoformat() in {d["attendance_date"] for d in r.json()}

    # Step 6: faculty enters assignment marks, then publishes them.
    r = client.get(f"{API}/courses/{cs101}/marks", headers=faculty)
    assert r.status_code == 200
    mark_records = []
    for s in r.json()["students"]:
        assignment = next(m for m in s["marks"] if m["assessment_type"] == "assignment")
        assert assignment["is_published"] is False
        assert Decimal(str(assignment["max_score"])) == 10
        score = 9 if s["roll_number"] == "24-BSSE-006" else assignment["score"]
        mark_records.append({"student_id": s["student_id"], "score": score})
    r = client.post(
        f"{API}/courses/{cs101}/marks",
        json={"assessment_type": "assignment", "max_score": 10, "records": mark_records},
        headers=faculty,
    )
    assert r.status_code == 200, r.text
    r = client.patch(
        f"{API}/courses/{cs101}/marks/publish",
        json={"assessment_type": "assignment"},
        headers=faculty,
    )
    assert r.status_code == 200, r.text
    assert r.json()["published_count"] == 10  # doc: "10 mark(s) published (assignment)"

    # Step 7: student sees attendance and published results.
    r = client.get(f"{API}/students/me/attendance", headers=student)
    assert r.status_code == 200
    after = {c["course_code"]: c for c in r.json()["courses"]}
    added = 0 if today in SEED_DAYS else 1  # today replaces a seeded date if it falls in range
    assert after["CS101"]["total_classes"] == before["CS101"]["total_classes"] + added
    assert after["CS101"]["absent_count"] >= 1
    for code in ("CS201", "CS301", "CS401", "CS501"):
        assert after[code]["attendance_percentage"] == before[code]["attendance_percentage"]
    assert r.json()["overall_attendance_percentage"] is not None
    r = client.get(f"{API}/students/me/results", headers=student)
    assert r.status_code == 200
    cs101_results = next(c for c in r.json()["courses"] if c["course_code"] == "CS101")
    by_type = {x["assessment_type"]: x for x in cs101_results["results"]}
    assert {"quiz", "midterm", "assignment"} <= set(by_type)
    assert Decimal(str(by_type["assignment"]["score"])) == 9
    assert Decimal(str(by_type["assignment"]["max_score"])) == 10

    # Step 8: student asks the assistant; fake Gemini answers, no fallback.
    r = client.post(
        f"{API}/ai/ask",
        json={"question": "What is my attendance in each course, and where am I below 75%?"},
        headers=student,
    )
    assert r.status_code == 200, r.text
    assert r.json() == {"answer": fake_gemini.reply, "fallback": False}
    assert len(fake_gemini.calls) == 1
    context = fake_gemini.calls[0]["context_json"]
    assert "CS101" in context and "password" not in context.lower()


def test_demo_ai_fallback_returns_200(seeded, client, fake_gemini, login):
    """'If Gemini is unavailable': 200 with fallback true and the documented text."""
    from app.ai.assistant import FALLBACK_MESSAGE

    fake_gemini.error = RuntimeError("boom")
    headers = login(STUDENT6, seed_module.STUDENT_PASSWORD)
    r = client.post(f"{API}/ai/ask", json={"question": "How many classes can I miss?"}, headers=headers)
    assert r.status_code == 200
    assert r.json() == {"answer": FALLBACK_MESSAGE, "fallback": True}
