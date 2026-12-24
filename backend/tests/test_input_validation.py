"""Boundary 422 tests for input validation (Requirement 5.6).

Fills gaps left by the per-feature tests: malformed or out-of-range bodies for
login, attendance upsert, marks upsert, hostel application, hostel review,
room/bed creation, allocation, complaint and /ai/ask. Each request is rejected
by Pydantic before any lookup, so the ids used here need not exist. Every 422
body must be ``{"detail": [...]}`` with no stack trace.
"""

import pytest

from app.models.course import Course

API = "/api/v1"
HOSTEL = f"{API}/hostel"

STUDENT = "student.a@example.test"
FACULTY = "faculty.a@example.test"
ADMIN = "hostel.admin@example.test"

ROOM_OK = {"building": "B", "room_number": "1", "capacity": 2}
ATT_OK = {"attendance_date": "2024-01-01", "records": [{"student_id": 1, "status": "present"}]}
MARKS_OK = {
    "assessment_type": "quiz",
    "max_score": "10",
    "records": [{"student_id": 1, "score": "5"}],
}

# (id, role email, method, path, json body)
CASES = [
    # login (no auth)
    ("login-whitespace-body", None, "POST", f"{API}/auth/login", "not-an-object"),
    ("login-list-body", None, "POST", f"{API}/auth/login", []),
    ("login-email-too-long", None, "POST", f"{API}/auth/login",
     {"email": "a" * 256, "password": "x"}),
    ("login-password-too-long", None, "POST", f"{API}/auth/login",
     {"email": "a@b.test", "password": "x" * 129}),
    # attendance upsert
    ("att-date-future", FACULTY, "POST", f"{API}/courses/COURSE_ID/attendance",
     {**ATT_OK, "attendance_date": "2999-01-01"}),
    ("att-records-null", FACULTY, "POST", f"{API}/courses/COURSE_ID/attendance",
     {**ATT_OK, "records": None}),
    ("att-record-missing-student", FACULTY, "POST", f"{API}/courses/COURSE_ID/attendance",
     {**ATT_OK, "records": [{"status": "present"}]}),
    ("att-record-string-student", FACULTY, "POST", f"{API}/courses/COURSE_ID/attendance",
     {**ATT_OK, "records": [{"student_id": "abc", "status": "present"}]}),
    ("att-record-missing-status", FACULTY, "POST", f"{API}/courses/COURSE_ID/attendance",
     {**ATT_OK, "records": [{"student_id": 1}]}),
    ("att-status-uppercase", FACULTY, "POST", f"{API}/courses/COURSE_ID/attendance",
     {**ATT_OK, "records": [{"student_id": 1, "status": "PRESENT"}]}),
    ("att-course-id-not-int", FACULTY, "POST", f"{API}/courses/abc/attendance", ATT_OK),
    # marks upsert
    ("marks-max-score-over-1000", FACULTY, "POST", f"{API}/courses/COURSE_ID/marks",
     {**MARKS_OK, "max_score": "1001"}),
    ("marks-max-score-negative", FACULTY, "POST", f"{API}/courses/COURSE_ID/marks",
     {**MARKS_OK, "max_score": "-5"}),
    ("marks-score-three-decimals", FACULTY, "POST", f"{API}/courses/COURSE_ID/marks",
     {**MARKS_OK, "records": [{"student_id": 1, "score": "5.123"}]}),
    ("marks-score-not-number", FACULTY, "POST", f"{API}/courses/COURSE_ID/marks",
     {**MARKS_OK, "records": [{"student_id": 1, "score": "abc"}]}),
    ("marks-missing-assessment-type", FACULTY, "POST", f"{API}/courses/COURSE_ID/marks",
     {"max_score": "10", "records": [{"student_id": 1, "score": "5"}]}),
    ("marks-missing-max-score", FACULTY, "POST", f"{API}/courses/COURSE_ID/marks",
     {"assessment_type": "quiz", "records": [{"student_id": 1, "score": "5"}]}),
    ("marks-extra-field", FACULTY, "POST", f"{API}/courses/COURSE_ID/marks",
     {**MARKS_OK, "is_published": True}),
    ("marks-record-extra-field", FACULTY, "POST", f"{API}/courses/COURSE_ID/marks",
     {**MARKS_OK, "records": [{"student_id": 1, "score": "5", "grade": "A"}]}),
    # hostel application (student)
    ("apply-missing-room-type", STUDENT, "POST", f"{API}/students/me/hostel/application", {}),
    ("apply-room-type-null", STUDENT, "POST", f"{API}/students/me/hostel/application",
     {"preferred_room_type": None}),
    ("apply-requirements-too-long", STUDENT, "POST", f"{API}/students/me/hostel/application",
     {"preferred_room_type": "single", "special_requirements": "x" * 501}),
    ("apply-requirements-not-string", STUDENT, "POST", f"{API}/students/me/hostel/application",
     {"preferred_room_type": "single", "special_requirements": 5}),
    ("apply-student-id-injected", STUDENT, "POST", f"{API}/students/me/hostel/application",
     {"preferred_room_type": "single", "student_id": 2}),
    # complaint (student)
    ("complaint-missing-description", STUDENT, "POST", f"{API}/students/me/complaints", {}),
    ("complaint-whitespace-description", STUDENT, "POST", f"{API}/students/me/complaints",
     {"description": "   \n\t "}),
    ("complaint-too-long", STUDENT, "POST", f"{API}/students/me/complaints",
     {"description": "x" * 1001}),
    ("complaint-not-string", STUDENT, "POST", f"{API}/students/me/complaints",
     {"description": ["leak"]}),
    # hostel review
    ("review-missing-status", ADMIN, "PATCH", f"{HOSTEL}/applications/1", {}),
    ("review-reject-whitespace-reason", ADMIN, "PATCH", f"{HOSTEL}/applications/1",
     {"status": "rejected", "rejection_reason": "   "}),
    ("review-reject-reason-too-long", ADMIN, "PATCH", f"{HOSTEL}/applications/1",
     {"status": "rejected", "rejection_reason": "x" * 501}),
    ("review-reject-reason-null", ADMIN, "PATCH", f"{HOSTEL}/applications/1",
     {"status": "rejected", "rejection_reason": None}),
    ("review-status-uppercase", ADMIN, "PATCH", f"{HOSTEL}/applications/1",
     {"status": "APPROVED"}),
    # room creation
    ("room-capacity-21", ADMIN, "POST", f"{HOSTEL}/rooms", {**ROOM_OK, "capacity": 21}),
    ("room-capacity-negative", ADMIN, "POST", f"{HOSTEL}/rooms", {**ROOM_OK, "capacity": -1}),
    ("room-capacity-string", ADMIN, "POST", f"{HOSTEL}/rooms", {**ROOM_OK, "capacity": "two"}),
    ("room-capacity-fraction", ADMIN, "POST", f"{HOSTEL}/rooms", {**ROOM_OK, "capacity": 1.5}),
    ("room-capacity-missing", ADMIN, "POST", f"{HOSTEL}/rooms",
     {"building": "B", "room_number": "1"}),
    ("room-building-blank", ADMIN, "POST", f"{HOSTEL}/rooms", {**ROOM_OK, "building": "   "}),
    ("room-building-too-long", ADMIN, "POST", f"{HOSTEL}/rooms",
     {**ROOM_OK, "building": "b" * 51}),
    ("room-number-blank", ADMIN, "POST", f"{HOSTEL}/rooms", {**ROOM_OK, "room_number": ""}),
    ("room-number-too-long", ADMIN, "POST", f"{HOSTEL}/rooms",
     {**ROOM_OK, "room_number": "9" * 21}),
    ("room-number-not-string", ADMIN, "POST", f"{HOSTEL}/rooms", {**ROOM_OK, "room_number": 101}),
    # bed creation
    ("bed-label-blank", ADMIN, "POST", f"{HOSTEL}/rooms/1/beds", {"bed_label": "   "}),
    ("bed-label-too-long", ADMIN, "POST", f"{HOSTEL}/rooms/1/beds", {"bed_label": "x" * 21}),
    ("bed-label-not-string", ADMIN, "POST", f"{HOSTEL}/rooms/1/beds", {"bed_label": 7}),
    ("bed-label-extra-field", ADMIN, "POST", f"{HOSTEL}/rooms/1/beds",
     {"bed_label": "A", "is_unavailable": True}),
    ("bed-room-id-not-int", ADMIN, "POST", f"{HOSTEL}/rooms/abc/beds", {"bed_label": "A"}),
    # allocation
    ("alloc-ids-float", ADMIN, "POST", f"{HOSTEL}/allocations",
     {"application_id": 1.5, "bed_id": 1}),
    ("alloc-bed-id-string", ADMIN, "POST", f"{HOSTEL}/allocations",
     {"application_id": 1, "bed_id": "x"}),
    ("alloc-not-object", ADMIN, "POST", f"{HOSTEL}/allocations", [1, 2]),
    # complaint review (hostel)
    ("complaint-patch-status-null", ADMIN, "PATCH", f"{HOSTEL}/complaints/1", {"status": None}),
    ("complaint-patch-assignee-string", ADMIN, "PATCH", f"{HOSTEL}/complaints/1",
     {"assigned_to_user_id": "abc"}),
    # /ai/ask
    ("ai-missing-question", STUDENT, "POST", f"{API}/ai/ask", {}),
    ("ai-question-null", STUDENT, "POST", f"{API}/ai/ask", {"question": None}),
    ("ai-question-number", STUDENT, "POST", f"{API}/ai/ask", {"question": 42}),
    ("ai-question-list", STUDENT, "POST", f"{API}/ai/ask", {"question": ["a"]}),
    ("ai-body-not-object", STUDENT, "POST", f"{API}/ai/ask", "hello"),
    ("ai-faculty-blank", FACULTY, "POST", f"{API}/ai/ask", {"question": "  \n "}),
]


@pytest.mark.parametrize(
    "email,method,path,body",
    [c[1:] for c in CASES],
    ids=[c[0] for c in CASES],
)
def test_invalid_input_returns_422_without_leaks(
    client, db_session, users, auth_headers, email, method, path, body
):
    if "COURSE_ID" in path:
        course = Course(code="IV1", title="Validation", faculty_id=users["faculty"].faculty_row.id)
        db_session.add(course)
        db_session.flush()
        path = path.replace("COURSE_ID", str(course.id))
    headers = auth_headers(email) if email else {}
    resp = client.request(method, path, json=body, headers=headers)
    assert resp.status_code == 422, resp.text
    payload = resp.json()
    assert set(payload) == {"detail"}
    assert "Traceback" not in resp.text
    assert "password_hash" not in resp.text
