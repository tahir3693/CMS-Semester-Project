"""Feature: student-portal, Properties 18-20: student complaints.

**Validates: Requirements 11.1, 11.3, 11.5, 11.6, 11.7, 12.1, 12.2, 12.3, 12.4, 13.1, 13.2, 13.3**

Hypothesis examples share one rolled-back transaction per test, so each example
first deletes the fixture students' complaints and hostel applications.
"""
import uuid
from datetime import datetime, timedelta, timezone

from hypothesis import HealthCheck, given, settings, strategies as st
from sqlalchemy import delete, func, select

from app.models.complaint import Complaint
from app.models.hostel_allocation import HostelAllocation
from app.models.hostel_application import HostelApplication
from app.models.hostel_bed import HostelBed
from app.models.hostel_room import HostelRoom

URL = "/api/v1/students/me/complaints"
BASE_TS = datetime(2024, 1, 1, tzinfo=timezone.utc)
SETTINGS = dict(max_examples=25, deadline=None, suppress_health_check=list(HealthCheck))

# Letters/digits and inner spaces; strip() in test and validator agree.
_desc = st.text(alphabet="abcdefghijklmnopqrstuvwxyz0123456789 ", min_size=1, max_size=60).filter(
    lambda s: s.strip() != ""
)


def _clear(db, *students):
    ids = [s.id for s in students]
    db.execute(delete(Complaint).where(Complaint.student_id.in_(ids)))
    db.execute(delete(HostelApplication).where(HostelApplication.student_id.in_(ids)))
    db.flush()
    db.expire_all()


def _count(db, student):
    return db.scalar(
        select(func.count()).select_from(Complaint).where(Complaint.student_id == student.id)
    )


def _allocate(db, student, active=True):
    app_row = HostelApplication(
        student_id=student.id,
        status="approved",
        preferred_room_type="single",
        submitted_at=BASE_TS,
    )
    db.add(app_row)
    db.flush()
    room = HostelRoom(room_number=f"C{uuid.uuid4().hex[:8]}", capacity=2)
    db.add(room)
    db.flush()
    bed = HostelBed(room_id=room.id, bed_label=f"B{uuid.uuid4().hex[:6]}")
    db.add(bed)
    db.flush()
    db.add(
        HostelAllocation(
            application_id=app_row.id,
            bed_id=bed.id,
            active=active,
            allocated_at=BASE_TS + timedelta(hours=1),
        )
    )
    db.flush()


def _dt(value):
    return datetime.fromisoformat(value.replace("Z", "+00:00"))


@settings(**SETTINGS)
@given(
    alloc=st.sampled_from(["active", "inactive", "none", "application_only"]),
    description=_desc,
    pad=st.text(alphabet=" \t", max_size=4),
)
def test_property_18_complaint_requires_active_allocation(
    client, db_session, users, auth_headers, alloc, description, pad
):
    # Feature: student-portal, Property 18: Complaint creation requires an active allocation
    a, b = users["student_a"].student, users["student_b"].student
    _clear(db_session, a, b)
    if alloc == "active":
        _allocate(db_session, a, active=True)
    elif alloc == "inactive":
        _allocate(db_session, a, active=False)
    elif alloc == "application_only":
        db_session.add(
            HostelApplication(
                student_id=a.id, status="pending", preferred_room_type="double",
                submitted_at=BASE_TS,
            )
        )
        db_session.flush()
    before_a, before_b = _count(db_session, a), _count(db_session, b)

    resp = client.post(
        URL, json={"description": pad + description + pad},
        headers=auth_headers(users["student_a"].email),
    )
    db_session.expire_all()
    if alloc == "active":
        assert resp.status_code == 201, resp.text
        out = resp.json()
        assert out["status"] == "open"
        assert out["description"] == description.strip()
        assert _dt(out["created_at"]) is not None
        row = db_session.get(Complaint, out["id"])
        assert row.student_id == a.id
        assert row.status == "open"
        assert row.description == description.strip()
        assert _count(db_session, a) == before_a + 1
    else:
        assert resp.status_code == 409, resp.text
        assert _count(db_session, a) == before_a
    assert _count(db_session, b) == before_b


@settings(**SETTINGS)
@given(
    kind=st.sampled_from(["missing", "empty", "whitespace", "too_long", "extra_field", "non_string"]),
    ws=st.text(alphabet=" \t\n", min_size=1, max_size=6),
    extra_len=st.integers(min_value=1, max_value=40),
    extra_name=st.sampled_from(["status", "student_id", "id", "created_at", "unknown"]),
    valid=_desc,
    bad_value=st.one_of(st.integers(), st.booleans(), st.lists(st.integers(), max_size=2)),
)
def test_property_19_complaint_input_validation(
    client, db_session, users, auth_headers, kind, ws, extra_len, extra_name, valid, bad_value
):
    # Feature: student-portal, Property 19: Complaint input validation
    a = users["student_a"].student
    _clear(db_session, a)
    _allocate(db_session, a)

    if kind == "missing":
        body = {}
    elif kind == "empty":
        body = {"description": ""}
    elif kind == "whitespace":
        body = {"description": ws}
    elif kind == "too_long":
        body = {"description": " " + "x" * (1000 + extra_len) + " "}
    elif kind == "extra_field":
        body = {"description": valid, extra_name: "resolved"}
    else:
        body = {"description": bad_value}

    resp = client.post(URL, json=body, headers=auth_headers(users["student_a"].email))
    assert resp.status_code == 422, resp.text
    assert _count(db_session, a) == 0


@settings(**SETTINGS)
@given(
    a_items=st.lists(
        st.tuples(_desc, st.integers(0, 4), st.sampled_from(["open", "in_progress", "resolved"])),
        max_size=6,
    ),
    b_items=st.lists(
        st.tuples(_desc, st.integers(0, 4), st.sampled_from(["open", "in_progress", "resolved"])),
        max_size=6,
    ),
    where=st.sampled_from(["query", "body", "header"]),
    caller=st.sampled_from(["student_a", "student_b"]),
)
def test_property_20_complaints_list_exact_ordered_isolated(
    client, db_session, users, auth_headers, a_items, b_items, where, caller
):
    # Feature: student-portal, Property 20: Complaints list is exact, shaped and ordered, and isolated
    a, b = users["student_a"].student, users["student_b"].student
    _clear(db_session, a, b)

    def add(student, items, tag):
        rows = []
        for i, (desc, hours, st_) in enumerate(items):
            row = Complaint(
                student_id=student.id,
                description=f"{tag}{i}-{desc}",
                status=st_,
                created_at=BASE_TS + timedelta(hours=hours),
            )
            db_session.add(row)
            rows.append(row)
        db_session.flush()
        return rows

    a_rows, b_rows = add(a, a_items, "A"), add(b, b_items, "B")
    me_rows, other_rows = (a_rows, b_rows) if caller == "student_a" else (b_rows, a_rows)
    other = b if caller == "student_a" else a

    headers = auth_headers(users[caller].email)
    supplied = {"student_id": other.id, "id": other.id, "user_id": other.user_id}
    kwargs, hdrs = {}, dict(headers)
    if where == "query":
        kwargs["params"] = supplied
    elif where == "body":
        kwargs["json"] = supplied
    else:
        hdrs["X-Student-Id"] = str(other.id)

    resp = client.request("GET", URL, headers=hdrs, **kwargs)
    assert resp.status_code == 200, resp.text
    body = resp.json()

    expected = sorted(me_rows, key=lambda r: (r.created_at, r.id), reverse=True)
    assert [c["id"] for c in body] == [r.id for r in expected]
    assert not {c["id"] for c in body} & {r.id for r in other_rows}
    for item, row in zip(body, expected):
        assert set(item) == {"id", "description", "status", "created_at"}
        assert item["description"] == row.description
        assert item["status"] == row.status
        assert _dt(item["created_at"]) == row.created_at
