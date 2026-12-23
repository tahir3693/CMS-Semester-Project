"""Feature: hostel-portal, property tests for rooms, beds and allocation.

Hypothesis examples share one rolled-back transaction per test, so every example
creates its own uniquely numbered room.
"""
import uuid

from hypothesis import HealthCheck, given, settings, strategies as st

HOSTEL_SETTINGS = dict(max_examples=25, deadline=None, suppress_health_check=list(HealthCheck))
ROOMS_URL = "/api/v1/hostel/rooms"

_label_st = st.text(alphabet="ABCDEFGHJKLMNPQRSTUVWXYZ0123456789", min_size=1, max_size=10)


@settings(**HOSTEL_SETTINGS)
@given(
    capacity=st.integers(min_value=1, max_value=8),
    existing=st.integers(min_value=0, max_value=7),
    label=_label_st,
)
def test_property_7_created_bed_starts_available(
    client, users, auth_headers, capacity, existing, label
):
    # Feature: hostel-portal, Property 7: Creating a bed always starts available
    # **Validates: Requirements 4.1**
    existing = min(existing, capacity - 1)  # room must have fewer beds than capacity
    headers = auth_headers(users["hostel_admin"].email)
    room = client.post(
        ROOMS_URL,
        json={
            "building": "Block-P7",
            "room_number": f"R{uuid.uuid4().hex[:10]}",
            "capacity": capacity,
        },
        headers=headers,
    )
    assert room.status_code == 201, room.text
    room_id = room.json()["id"]

    for i in range(existing):  # labels cannot collide with `label` (lowercase prefix)
        r = client.post(
            f"{ROOMS_URL}/{room_id}/beds", json={"bed_label": f"x{i}"}, headers=headers
        )
        assert r.status_code == 201, r.text

    resp = client.post(
        f"{ROOMS_URL}/{room_id}/beds", json={"bed_label": label}, headers=headers
    )
    assert resp.status_code == 201, resp.text
    body = resp.json()
    assert body["is_unavailable"] is False
    assert body["status"] == "available"
    assert body["bed_label"] == label


_p5_text_st = st.text(alphabet="abcdefghijklmnopqrstuvwxyz", min_size=1, max_size=20)


@settings(**HOSTEL_SETTINGS)
@given(
    capacity=st.integers(min_value=1, max_value=20),
    new_building=_p5_text_st,
    new_capacity=st.integers(min_value=1, max_value=20),
    supply=st.sets(st.sampled_from(["building", "room_number", "capacity"]), min_size=1),
)
def test_property_5_partial_room_update_changes_only_supplied_fields(
    client, users, auth_headers, capacity, new_building, new_capacity, supply
):
    # Feature: hostel-portal, Property 5: Partial room update changes only the supplied fields
    # **Validates: Requirements 3.3**
    headers = auth_headers(users["hostel_admin"].email)
    original = {
        "building": "Block-P5",
        "room_number": f"R{uuid.uuid4().hex[:10]}",
        "capacity": capacity,
    }
    created = client.post(ROOMS_URL, json=original, headers=headers)
    assert created.status_code == 201, created.text
    room_id = created.json()["id"]

    candidates = {
        "building": new_building,
        "room_number": f"N{uuid.uuid4().hex[:10]}",
        "capacity": new_capacity,
    }
    patch = {k: v for k, v in candidates.items() if k in supply}
    resp = client.patch(f"{ROOMS_URL}/{room_id}", json=patch, headers=headers)
    assert resp.status_code == 200, resp.text

    expected = {**original, **patch}
    body = resp.json()
    for field, value in expected.items():
        assert body[field] == value
    fetched = client.get(f"{ROOMS_URL}/{room_id}", headers=headers).json()
    for field, value in expected.items():
        assert fetched[field] == value


@settings(**HOSTEL_SETTINGS)
@given(
    building=_p5_text_st,
    other_building=_p5_text_st,
    capacity=st.integers(min_value=1, max_value=20),
    other_capacity=st.integers(min_value=1, max_value=20),
    via_update=st.booleans(),
)
def test_property_4_duplicate_room_number_is_rejected(
    client, users, auth_headers, building, other_building, capacity, other_capacity, via_update
):
    # Feature: hostel-portal, Property 4: Duplicate room number is always rejected
    # **Validates: Requirements 3.2**
    headers = auth_headers(users["hostel_admin"].email)
    number = f"D{uuid.uuid4().hex[:10]}"
    first = client.post(
        ROOMS_URL,
        json={"building": building, "room_number": number, "capacity": capacity},
        headers=headers,
    )
    assert first.status_code == 201, first.text

    second_number = f"E{uuid.uuid4().hex[:10]}"
    if via_update:
        second = client.post(
            ROOMS_URL,
            json={"building": other_building, "room_number": second_number, "capacity": other_capacity},
            headers=headers,
        )
        assert second.status_code == 201, second.text
    before = client.get(ROOMS_URL, headers=headers).json()

    if via_update:
        resp = client.patch(
            f"{ROOMS_URL}/{second.json()['id']}", json={"room_number": number}, headers=headers
        )
    else:
        resp = client.post(
            ROOMS_URL,
            json={"building": other_building, "room_number": number, "capacity": other_capacity},
            headers=headers,
        )
    assert resp.status_code == 409, resp.text
    assert client.get(ROOMS_URL, headers=headers).json() == before


_p3_building_st = st.text(alphabet="abcdefghijklmnopqrstuvwxyz -", min_size=1, max_size=50).map(
    str.strip
).filter(bool)


@settings(**HOSTEL_SETTINGS)
@given(
    building=_p3_building_st,
    suffix_len=st.integers(min_value=0, max_value=10),
    capacity=st.integers(min_value=1, max_value=20),
)
def test_property_3_created_room_starts_at_zero_occupancy(
    client, users, auth_headers, building, suffix_len, capacity
):
    # Feature: hostel-portal, Property 3: Creating a room always starts at zero occupancy
    # **Validates: Requirements 3.1**
    headers = auth_headers(users["hostel_admin"].email)
    room_number = "Q" + uuid.uuid4().hex[:suffix_len] + "-" + uuid.uuid4().hex[:6]
    payload = {"building": building, "room_number": room_number, "capacity": capacity}

    resp = client.post(ROOMS_URL, json=payload, headers=headers)
    assert resp.status_code == 201, resp.text
    body = resp.json()
    assert body["building"] == building
    assert body["room_number"] == room_number
    assert body["capacity"] == capacity
    assert body["occupancy"] == 0
    assert body["available_beds_count"] == 0
    assert body["occupied_beds_count"] == 0
    assert body["unavailable_beds_count"] == 0
    assert body["beds"] == []


@settings(**HOSTEL_SETTINGS)
@given(
    capacity=st.integers(min_value=1, max_value=8),
    extra_attempts=st.integers(min_value=1, max_value=3),
)
def test_property_8_room_never_gains_more_beds_than_capacity(
    client, users, auth_headers, capacity, extra_attempts
):
    # Feature: hostel-portal, Property 8: A room never gains more beds than its capacity
    # **Validates: Requirements 4.2**
    headers = auth_headers(users["hostel_admin"].email)
    room = client.post(
        ROOMS_URL,
        json={
            "building": "Block-P8",
            "room_number": f"R{uuid.uuid4().hex[:10]}",
            "capacity": capacity,
        },
        headers=headers,
    )
    assert room.status_code == 201, room.text
    room_id = room.json()["id"]

    for i in range(capacity):
        r = client.post(
            f"{ROOMS_URL}/{room_id}/beds", json={"bed_label": f"b{i}"}, headers=headers
        )
        assert r.status_code == 201, r.text

    before = client.get(f"{ROOMS_URL}/{room_id}", headers=headers).json()
    assert len(before["beds"]) == capacity

    for j in range(extra_attempts):
        resp = client.post(
            f"{ROOMS_URL}/{room_id}/beds", json={"bed_label": f"extra{j}"}, headers=headers
        )
        assert resp.status_code == 409, resp.text

    after = client.get(f"{ROOMS_URL}/{room_id}", headers=headers).json()
    assert len(after["beds"]) == capacity
    assert after == before


@settings(**HOSTEL_SETTINGS)
@given(
    label=_label_st,
    capacity=st.integers(min_value=2, max_value=6),
    other_capacity=st.integers(min_value=1, max_value=6),
)
def test_property_9_bed_labels_unique_within_room_not_globally(
    client, users, auth_headers, label, capacity, other_capacity
):
    # Feature: hostel-portal, Property 9: Bed labels are unique within a room, not globally
    # **Validates: Requirements 4.3**
    headers = auth_headers(users["hostel_admin"].email)
    room_ids = []
    for cap in (capacity, other_capacity):
        room = client.post(
            ROOMS_URL,
            json={"building": "Block-P9", "room_number": f"R{uuid.uuid4().hex[:10]}", "capacity": cap},
            headers=headers,
        )
        assert room.status_code == 201, room.text
        room_ids.append(room.json()["id"])
    first_room, other_room = room_ids
    first = client.post(
        f"{ROOMS_URL}/{first_room}/beds", json={"bed_label": label}, headers=headers
    )
    assert first.status_code == 201, first.text
    before = client.get(f"{ROOMS_URL}/{first_room}", headers=headers).json()
    dup = client.post(
        f"{ROOMS_URL}/{first_room}/beds", json={"bed_label": label}, headers=headers
    )
    assert dup.status_code == 409, dup.text
    assert client.get(f"{ROOMS_URL}/{first_room}", headers=headers).json() == before
    # Same label in a different room is allowed.
    other = client.post(
        f"{ROOMS_URL}/{other_room}/beds", json={"bed_label": label}, headers=headers
    )
    assert other.status_code == 201, other.text
    assert other.json()["bed_label"] == label


@settings(**HOSTEL_SETTINGS)
@given(
    initial_unavailable=st.booleans(),
    new_unavailable=st.booleans(),
    label=_label_st,
    new_label=_label_st,
    supply=st.sets(st.sampled_from(["is_unavailable", "bed_label"]), min_size=1),
)
def test_property_10_partial_bed_update_changes_only_supplied_fields(
    client, users, auth_headers, initial_unavailable, new_unavailable, label, new_label, supply
):
    # Feature: hostel-portal, Property 10: Partial bed update changes only the supplied fields
    # **Validates: Requirements 4.4**
    headers = auth_headers(users["hostel_admin"].email)
    room = client.post(
        ROOMS_URL,
        json={"building": "Block-P10", "room_number": f"R{uuid.uuid4().hex[:10]}", "capacity": 2},
        headers=headers,
    )
    assert room.status_code == 201, room.text
    room_id = room.json()["id"]
    # Distinct label prefixes so the new label never collides with an existing one.
    bed = client.post(
        f"{ROOMS_URL}/{room_id}/beds", json={"bed_label": f"a{label}"}, headers=headers
    )
    assert bed.status_code == 201, bed.text
    bed_id = bed.json()["id"]
    if initial_unavailable:
        r = client.patch(
            f"/api/v1/hostel/beds/{bed_id}", json={"is_unavailable": True}, headers=headers
        )
        assert r.status_code == 200, r.text

    candidates = {"is_unavailable": new_unavailable, "bed_label": f"b{new_label}"}
    patch = {k: v for k, v in candidates.items() if k in supply}
    resp = client.patch(f"/api/v1/hostel/beds/{bed_id}", json=patch, headers=headers)
    assert resp.status_code == 200, resp.text

    expected = {"is_unavailable": initial_unavailable, "bed_label": f"a{label}", **patch}
    body = resp.json()
    assert body["is_unavailable"] == expected["is_unavailable"]
    assert body["bed_label"] == expected["bed_label"]
    assert body["status"] == ("unavailable" if expected["is_unavailable"] else "available")

    fetched = client.get(f"{ROOMS_URL}/{room_id}", headers=headers).json()
    stored = next(b for b in fetched["beds"] if b["id"] == bed_id)
    assert stored["is_unavailable"] == expected["is_unavailable"]
    assert stored["bed_label"] == expected["bed_label"]
    assert stored["status"] == body["status"]


_p12_building_st = st.text(alphabet="ABCDEFGH123", min_size=1, max_size=3)
_p12_number_st = st.text(alphabet="ABCDEFGH123", min_size=1, max_size=3)


@settings(**HOSTEL_SETTINGS)
@given(
    rooms=st.lists(
        st.tuples(_p12_building_st, _p12_number_st), min_size=2, max_size=8
    )
)
def test_property_12_room_list_sorted_by_building_room_number_id(
    client, users, auth_headers, rooms
):
    # Feature: hostel-portal, Property 12: Room list is always sorted by building, room number, id
    # **Validates: Requirements 5.1**
    headers = auth_headers(users["hostel_admin"].email)
    run_tag = uuid.uuid4().hex[:6].upper()
    created_ids = set()
    for i, (building, number) in enumerate(rooms):
        # Unique suffix keeps room numbers globally unique; sort order stays driven by
        # the generated building and number prefix.
        resp = client.post(
            ROOMS_URL,
            json={
                "building": f"{building}-{run_tag}",
                "room_number": f"{number}-{run_tag}-{i}",
                "capacity": 1,
            },
            headers=headers,
        )
        assert resp.status_code == 201, resp.text
        created_ids.add(resp.json()["id"])

    listing = client.get(ROOMS_URL, headers=headers)
    assert listing.status_code == 200, listing.text
    rows = listing.json()
    ours = [r for r in rows if r["id"] in created_ids]
    assert len(ours) == len(created_ids)
    keys = [(r["building"], r["room_number"], r["id"]) for r in ours]
    assert keys == sorted(keys)
    # The whole list preserves the same relative order as the server returned it.
    assert [r["id"] for r in rows if r["id"] in created_ids] == [r["id"] for r in ours]


@settings(**HOSTEL_SETTINGS)
@given(
    capacity=st.integers(min_value=1, max_value=6),
    label=_label_st,
    also_rename=st.booleans(),
)
def test_property_11_allocated_bed_cannot_be_marked_unavailable(
    client, db_session, users, auth_headers, capacity, label, also_rename
):
    # Feature: hostel-portal, Property 11: An actively allocated bed cannot be marked unavailable
    # **Validates: Requirements 4.5**
    from conftest import make_extra_student
    from app.models.hostel_allocation import HostelAllocation
    from app.models.hostel_application import HostelApplication

    headers = auth_headers(users["hostel_admin"].email)
    room = client.post(
        ROOMS_URL,
        json={
            "building": "Block-P11",
            "room_number": f"R{uuid.uuid4().hex[:10]}",
            "capacity": capacity,
        },
        headers=headers,
    )
    assert room.status_code == 201, room.text
    room_id = room.json()["id"]
    bed = client.post(
        f"{ROOMS_URL}/{room_id}/beds", json={"bed_label": label}, headers=headers
    )
    assert bed.status_code == 201, bed.text
    bed_id = bed.json()["id"]

    student = make_extra_student(db_session)
    application = HostelApplication(student_id=student.id, status="approved")
    db_session.add(application)
    db_session.flush()
    # The allocation endpoint is a later task; insert the Active_Allocation directly.
    db_session.add(HostelAllocation(application_id=application.id, bed_id=bed_id, active=True))
    db_session.flush()

    before = client.get(f"{ROOMS_URL}/{room_id}", headers=headers).json()
    patch = {"is_unavailable": True}
    if also_rename:
        patch["bed_label"] = "renamed"
    resp = client.patch(f"/api/v1/hostel/beds/{bed_id}", json=patch, headers=headers)
    assert resp.status_code == 409, resp.text
    after = client.get(f"{ROOMS_URL}/{room_id}", headers=headers).json()
    assert after == before
    assert after["beds"][0]["is_unavailable"] is False
    assert after["beds"][0]["status"] == "occupied"


@settings(**HOSTEL_SETTINGS)
@given(
    states=st.lists(
        st.sampled_from(["available", "occupied", "unavailable", "released"]),
        min_size=0,
        max_size=8,
    ),
    extra_capacity=st.integers(min_value=0, max_value=3),
)
def test_property_13_room_and_bed_counts_match_derived_bed_status(
    client, users, auth_headers, db_session, states, extra_capacity
):
    # Feature: hostel-portal, Property 13: Room and bed counts always match derived Bed_Status
    # **Validates: Requirements 5.2, 5.3, 5.4**
    from app.models.hostel_allocation import HostelAllocation
    from app.models.hostel_application import HostelApplication
    from conftest import make_extra_student

    headers = auth_headers(users["hostel_admin"].email)
    room = client.post(
        ROOMS_URL,
        json={
            "building": "Block-P13",
            "room_number": f"R{uuid.uuid4().hex[:10]}",
            "capacity": max(1, len(states) + extra_capacity),
        },
        headers=headers,
    )
    assert room.status_code == 201, room.text
    room_id = room.json()["id"]

    expected = {}  # bed_id -> expected status
    for i, state in enumerate(states):
        bed = client.post(
            f"{ROOMS_URL}/{room_id}/beds", json={"bed_label": f"b{i}"}, headers=headers
        )
        assert bed.status_code == 201, bed.text
        bed_id = bed.json()["id"]
        if state in ("occupied", "released"):
            student = make_extra_student(db_session)
            application = HostelApplication(student_id=student.id, status="approved")
            db_session.add(application)
            db_session.flush()
            db_session.add(
                HostelAllocation(
                    application_id=application.id, bed_id=bed_id, active=(state == "occupied")
                )
            )
            db_session.flush()
        if state == "unavailable":
            r = client.patch(
                f"/api/v1/hostel/beds/{bed_id}", json={"is_unavailable": True}, headers=headers
            )
            assert r.status_code == 200, r.text
        expected[bed_id] = "occupied" if state == "occupied" else (
            "unavailable" if state == "unavailable" else "available"
        )

    resp = client.get(ROOMS_URL, headers=headers)
    assert resp.status_code == 200, resp.text
    body = next(r for r in resp.json() if r["id"] == room_id)
    assert {b["id"]: b["status"] for b in body["beds"]} == expected
    statuses = list(expected.values())
    assert body["occupancy"] == statuses.count("occupied")
    assert body["occupied_beds_count"] == statuses.count("occupied")
    assert body["available_beds_count"] == statuses.count("available")
    assert body["unavailable_beds_count"] == statuses.count("unavailable")
    assert (
        body["available_beds_count"] + body["occupied_beds_count"] + body["unavailable_beds_count"]
        == len(body["beds"])
    )


@settings(**HOSTEL_SETTINGS)
@given(
    capacity=st.integers(min_value=1, max_value=6),
    bed_labels=st.lists(_label_st, max_size=6, unique=True),
    unavailable=st.sets(st.integers(min_value=0, max_value=5)),
)
def test_property_15_single_room_view_matches_list_entry(
    client, users, auth_headers, capacity, bed_labels, unavailable
):
    # Feature: hostel-portal, Property 15: Single-room view matches its list entry
    # **Validates: Requirements 5.8**
    headers = auth_headers(users["hostel_admin"].email)
    room = client.post(
        ROOMS_URL,
        json={
            "building": "Block-P15",
            "room_number": f"R{uuid.uuid4().hex[:10]}",
            "capacity": capacity,
        },
        headers=headers,
    )
    assert room.status_code == 201, room.text
    room_id = room.json()["id"]

    for i, label in enumerate(bed_labels[:capacity]):
        b = client.post(
            f"{ROOMS_URL}/{room_id}/beds", json={"bed_label": label}, headers=headers
        )
        assert b.status_code == 201, b.text
        if i in unavailable:
            u = client.patch(
                f"/api/v1/hostel/beds/{b.json()['id']}",
                json={"is_unavailable": True},
                headers=headers,
            )
            assert u.status_code == 200, u.text

    single = client.get(f"{ROOMS_URL}/{room_id}", headers=headers)
    assert single.status_code == 200, single.text
    listing = client.get(ROOMS_URL, headers=headers)
    assert listing.status_code == 200, listing.text
    entry = next(r for r in listing.json() if r["id"] == room_id)
    assert single.json() == entry


_BED_STATES = ["available", "occupied", "unavailable"]


@settings(**HOSTEL_SETTINGS)
@given(
    rooms=st.lists(
        st.tuples(
            st.integers(min_value=0, max_value=1),
            st.lists(st.sampled_from(_BED_STATES), min_size=0, max_size=4),
        ),
        min_size=1,
        max_size=5,
    ),
    building_choice=st.sampled_from([None, 0, 1]),
    status_filter=st.sampled_from([None, "available", "occupied", "unavailable"]),
)
def test_property_14_rooms_filters_narrow_to_exact_matching_subset(
    client, users, auth_headers, db_session, rooms, building_choice, status_filter
):
    # Feature: hostel-portal, Property 14: Filters narrow results to exactly the matching subset
    # **Validates: Requirements 5.5, 5.6**
    from app.models.hostel_allocation import HostelAllocation
    from app.models.hostel_application import HostelApplication
    from conftest import make_extra_student

    headers = auth_headers(users["hostel_admin"].email)
    run_tag = uuid.uuid4().hex[:6].upper()
    buildings = [f"P14A-{run_tag}", f"P14B-{run_tag}"]

    created = {}  # room_id -> (building, {bed_id: status})
    for i, (b_idx, states) in enumerate(rooms):
        room = client.post(
            ROOMS_URL,
            json={
                "building": buildings[b_idx],
                "room_number": f"R{run_tag}-{i}",
                "capacity": max(1, len(states)),
            },
            headers=headers,
        )
        assert room.status_code == 201, room.text
        room_id = room.json()["id"]
        beds = {}
        for j, state in enumerate(states):
            bed = client.post(
                f"{ROOMS_URL}/{room_id}/beds", json={"bed_label": f"b{j}"}, headers=headers
            )
            assert bed.status_code == 201, bed.text
            bed_id = bed.json()["id"]
            if state == "occupied":
                student = make_extra_student(db_session)
                application = HostelApplication(student_id=student.id, status="approved")
                db_session.add(application)
                db_session.flush()
                db_session.add(
                    HostelAllocation(application_id=application.id, bed_id=bed_id, active=True)
                )
                db_session.flush()
            elif state == "unavailable":
                r = client.patch(
                    f"/api/v1/hostel/beds/{bed_id}",
                    json={"is_unavailable": True},
                    headers=headers,
                )
                assert r.status_code == 200, r.text
            beds[bed_id] = state
        created[room_id] = (buildings[b_idx], beds)

    params = {}
    if building_choice is not None:
        params["building"] = buildings[building_choice]
    if status_filter is not None:
        params["bed_status"] = status_filter

    resp = client.get(ROOMS_URL, params=params, headers=headers)
    assert resp.status_code == 200, resp.text
    rows = resp.json()

    # Every returned room must satisfy the building filter, even rooms we did not create.
    if "building" in params:
        assert all(r["building"] == params["building"] for r in rows)
    ours = {r["id"]: r for r in rows if r["id"] in created}

    expected = {}
    for room_id, (building, beds) in created.items():
        if "building" in params and building != params["building"]:
            continue
        matching = {
            bid: st_ for bid, st_ in beds.items()
            if status_filter is None or st_ == status_filter
        }
        if status_filter is not None and not matching:
            continue
        expected[room_id] = matching

    assert set(ours) == set(expected)
    for room_id, matching in expected.items():
        assert {b["id"]: b["status"] for b in ours[room_id]["beds"]} == matching
        if status_filter is not None:
            assert all(b["status"] == status_filter for b in ours[room_id]["beds"])


@settings(**HOSTEL_SETTINGS)
@given(
    mode=st.sampled_from(["none", "active", "released_only", "released_then_active"]),
    building=st.text(alphabet="ABCDEFGH-", min_size=1, max_size=8),
    label=_label_st,
    status=st.sampled_from(["pending", "approved", "rejected"]),
)
def test_property_16_application_detail_reports_correct_allocation_summary(
    client, users, auth_headers, db_session, mode, building, label, status
):
    # Feature: hostel-portal, Property 16: Application detail reports the correct allocation summary
    # **Validates: Requirements 6.1**
    from conftest import make_extra_student
    from app.models.hostel_allocation import HostelAllocation
    from app.models.hostel_application import HostelApplication

    headers = auth_headers(users["hostel_admin"].email)
    student = make_extra_student(db_session)
    application = HostelApplication(
        student_id=student.id,
        status=status,
        rejection_reason="Not eligible" if status == "rejected" else None,
    )
    db_session.add(application)
    db_session.flush()

    def _bed(bldg, bed_label):
        room = client.post(
            ROOMS_URL,
            json={"building": bldg, "room_number": f"R{uuid.uuid4().hex[:10]}", "capacity": 2},
            headers=headers,
        )
        assert room.status_code == 201, room.text
        bed = client.post(
            f"{ROOMS_URL}/{room.json()['id']}/beds",
            json={"bed_label": bed_label},
            headers=headers,
        )
        assert bed.status_code == 201, bed.text
        return room.json(), bed.json()

    expected = None
    if mode in ("released_only", "released_then_active"):
        _, old_bed = _bed("Old-Block", "OLD1")
        db_session.add(
            HostelAllocation(application_id=application.id, bed_id=old_bed["id"], active=False)
        )
        db_session.flush()
    if mode in ("active", "released_then_active"):
        room, bed = _bed(building, label)
        db_session.add(
            HostelAllocation(application_id=application.id, bed_id=bed["id"], active=True)
        )
        db_session.flush()
        expected = {
            "room_building": room["building"],
            "room_number": room["room_number"],
            "bed_label": bed["bed_label"],
        }

    resp = client.get(f"/api/v1/hostel/applications/{application.id}", headers=headers)
    assert resp.status_code == 200, resp.text
    body = resp.json()
    for field in (
        "id", "student_full_name", "student_roll_number", "student_program", "status",
        "rejection_reason", "submitted_at", "preferred_room_type", "special_requirements",
        "allocation",
    ):
        assert field in body
    assert body["id"] == application.id
    assert body["status"] == status
    assert body["student_roll_number"] == student.roll_number
    assert body["allocation"] == expected


@settings(**HOSTEL_SETTINGS)
@given(
    capacity=st.integers(min_value=1, max_value=6),
    occupied_count=st.integers(min_value=0, max_value=5),
    target_pick=st.integers(min_value=0, max_value=5),
)
def test_property_17_valid_allocation_succeeds_and_is_reported_correctly(
    client, db_session, users, auth_headers, capacity, occupied_count, target_pick
):
    # Feature: hostel-portal, Property 17: A valid allocation request always succeeds and is reported correctly
    # **Validates: Requirements 7.2**
    from conftest import make_extra_student
    from app.models.hostel_allocation import HostelAllocation
    from app.models.hostel_application import HostelApplication

    occupied_count = min(occupied_count, capacity - 1)  # room must keep a free slot
    headers = auth_headers(users["hostel_admin"].email)
    building = "Block-P17"
    room_number = f"R{uuid.uuid4().hex[:10]}"
    room = client.post(
        ROOMS_URL,
        json={"building": building, "room_number": room_number, "capacity": capacity},
        headers=headers,
    )
    assert room.status_code == 201, room.text
    room_id = room.json()["id"]
    bed_ids = {}
    for i in range(capacity):
        b = client.post(
            f"{ROOMS_URL}/{room_id}/beds", json={"bed_label": f"B{i}"}, headers=headers
        )
        assert b.status_code == 201, b.text
        bed_ids[i] = b.json()["id"]

    # Occupy the first `occupied_count` beds directly with other approved students.
    for i in range(occupied_count):
        other = make_extra_student(db_session)
        other_app = HostelApplication(student_id=other.id, status="approved")
        db_session.add(other_app)
        db_session.flush()
        db_session.add(
            HostelAllocation(application_id=other_app.id, bed_id=bed_ids[i], active=True)
        )
    db_session.flush()

    free_indexes = list(range(occupied_count, capacity))
    target_index = free_indexes[target_pick % len(free_indexes)]
    student = make_extra_student(db_session)
    application = HostelApplication(student_id=student.id, status="approved")
    db_session.add(application)
    db_session.flush()

    resp = client.post(
        "/api/v1/hostel/allocations",
        json={"application_id": application.id, "bed_id": bed_ids[target_index]},
        headers=headers,
    )
    assert resp.status_code == 201, resp.text
    body = resp.json()
    assert body["application_id"] == application.id
    assert body["bed_id"] == bed_ids[target_index]
    assert body["active"] is True
    assert body["room_building"] == building
    assert body["room_number"] == room_number
    assert body["bed_label"] == f"B{target_index}"
    from app.models.user import User

    assert body["student_full_name"] == db_session.get(User, student.user_id).full_name
    assert body["student_roll_number"] == student.roll_number
    assert body["allocated_at"]

    rows = (
        db_session.query(HostelAllocation)
        .filter(HostelAllocation.application_id == application.id)
        .all()
    )
    assert len(rows) == 1
    assert rows[0].id == body["id"]
    assert rows[0].active is True
    assert rows[0].bed_id == bed_ids[target_index]


_p20_op_st = st.tuples(
    st.sampled_from(["allocate", "release"]),
    st.integers(min_value=0, max_value=50),
    st.integers(min_value=0, max_value=50),
)


@settings(**HOSTEL_SETTINGS)
@given(
    capacities=st.lists(st.integers(min_value=1, max_value=3), min_size=1, max_size=3),
    n_applications=st.integers(min_value=1, max_value=5),
    ops=st.lists(_p20_op_st, min_size=1, max_size=15),
)
def test_property_20_occupancy_and_allocation_invariants_hold_after_any_sequence(
    client, users, auth_headers, db_session, capacities, n_applications, ops
):
    # Feature: hostel-portal, Property 20: Occupancy and allocation invariants hold
    # after any sequence of allocate/release operations
    # **Validates: Requirements 7.14, 11.5**
    from collections import Counter

    from sqlalchemy import select

    from app.models.hostel_allocation import HostelAllocation
    from app.models.hostel_application import HostelApplication
    from conftest import make_extra_student

    headers = auth_headers(users["hostel_admin"].email)
    tag = uuid.uuid4().hex[:8]

    room_ids, bed_ids = [], []
    for r_idx, cap in enumerate(capacities):
        room = client.post(
            ROOMS_URL,
            json={"building": "Block-P20", "room_number": f"R{tag}-{r_idx}", "capacity": cap},
            headers=headers,
        )
        assert room.status_code == 201, room.text
        room_ids.append(room.json()["id"])
        for b_idx in range(cap):
            bed = client.post(
                f"{ROOMS_URL}/{room.json()['id']}/beds",
                json={"bed_label": f"b{b_idx}"},
                headers=headers,
            )
            assert bed.status_code == 201, bed.text
            bed_ids.append(bed.json()["id"])

    application_ids = []
    for _ in range(n_applications):
        student = make_extra_student(db_session)
        application = HostelApplication(student_id=student.id, status="approved")
        db_session.add(application)
        db_session.flush()
        application_ids.append(application.id)

    allocation_ids = []

    def check_invariants():
        rows = db_session.execute(
            select(HostelAllocation.application_id, HostelAllocation.bed_id).where(
                HostelAllocation.active.is_(True),
                HostelAllocation.application_id.in_(application_ids),
            )
        ).all()
        assert max(Counter(a for a, _ in rows).values(), default=0) <= 1
        assert max(Counter(b for _, b in rows).values(), default=0) <= 1
        bed_rows = db_session.execute(
            select(HostelAllocation.bed_id).where(
                HostelAllocation.active.is_(True), HostelAllocation.bed_id.in_(bed_ids)
            )
        ).scalars().all()
        assert max(Counter(bed_rows).values(), default=0) <= 1

        listing = client.get(ROOMS_URL, headers=headers).json()
        ours = [r for r in listing if r["id"] in room_ids]
        assert len(ours) == len(room_ids)
        for room in ours:
            assert room["occupancy"] <= room["capacity"]
            assert room["occupancy"] == room["occupied_beds_count"]

        dash = client.get("/api/v1/hostel/dashboard", headers=headers)
        assert dash.status_code == 200, dash.text
        d = dash.json()
        assert d["total_beds"] == d["available_beds"] + d["occupied_beds"] + d["unavailable_beds"]

    check_invariants()
    for kind, a, b in ops:
        if kind == "allocate":
            resp = client.post(
                "/api/v1/hostel/allocations",
                json={
                    "application_id": application_ids[a % len(application_ids)],
                    "bed_id": bed_ids[b % len(bed_ids)],
                },
                headers=headers,
            )
            assert resp.status_code in (201, 409, 422), resp.text
            if resp.status_code == 201:
                allocation_ids.append(resp.json()["id"])
        elif allocation_ids:
            resp = client.patch(
                f"/api/v1/hostel/allocations/{allocation_ids[a % len(allocation_ids)]}",
                json={"active": False},
                headers=headers,
            )
            assert resp.status_code in (200, 409), resp.text
        check_invariants()


_P18_VIOLATIONS = [
    "missing_application",
    "missing_bed",
    "application_pending",
    "application_rejected",
    "application_has_active_allocation",
    "bed_has_active_allocation",
    "bed_unavailable",
    "room_full",
]


@settings(**HOSTEL_SETTINGS)
@given(violation=st.sampled_from(_P18_VIOLATIONS))
def test_property_18_allocation_precondition_violation_rejected_without_side_effects(
    client, db_session, users, auth_headers, violation
):
    # Feature: hostel-portal, Property 18: Every allocation precondition violation is rejected without side effects
    # **Validates: Requirements 7.4, 7.5, 7.6, 7.7, 7.8, 7.9**
    from sqlalchemy import select

    from app.models.hostel_allocation import HostelAllocation
    from app.models.hostel_application import HostelApplication
    from app.models.hostel_room import HostelRoom
    from conftest import make_extra_student

    headers = auth_headers(users["hostel_admin"].email)

    def _new_application(status_value):
        student = make_extra_student(db_session)
        app_row = HostelApplication(student_id=student.id, status=status_value)
        db_session.add(app_row)
        db_session.flush()
        return app_row

    def _snapshot():
        db_session.expire_all()
        rows = db_session.scalars(select(HostelAllocation).order_by(HostelAllocation.id)).all()
        return [(r.id, r.application_id, r.bed_id, r.active, r.released_at if hasattr(r, "released_at") else None) for r in rows]

    room = client.post(
        ROOMS_URL,
        json={
            "building": "Block-P18",
            "room_number": f"R{uuid.uuid4().hex[:10]}",
            "capacity": 3,
        },
        headers=headers,
    )
    assert room.status_code == 201, room.text
    room_id = room.json()["id"]
    bed_ids = []
    for i in range(2):
        b = client.post(
            f"{ROOMS_URL}/{room_id}/beds", json={"bed_label": f"b{i}"}, headers=headers
        )
        assert b.status_code == 201, b.text
        bed_ids.append(b.json()["id"])
    target_bed = bed_ids[0]
    application = _new_application("approved")
    application_id = application.id
    expected_status = 409

    if violation == "missing_application":
        application_id = 2_000_000_000
        expected_status = 404
    elif violation == "missing_bed":
        target_bed = 2_000_000_000
        expected_status = 404
    elif violation == "application_pending":
        application.status = "pending"
    elif violation == "application_rejected":
        application.status = "rejected"
    elif violation == "application_has_active_allocation":
        db_session.add(
            HostelAllocation(application_id=application.id, bed_id=bed_ids[1], active=True)
        )
    elif violation == "bed_has_active_allocation":
        other = _new_application("approved")
        db_session.add(HostelAllocation(application_id=other.id, bed_id=target_bed, active=True))
    elif violation == "bed_unavailable":
        r = client.patch(
            f"/api/v1/hostel/beds/{target_bed}", json={"is_unavailable": True}, headers=headers
        )
        assert r.status_code == 200, r.text
    elif violation == "room_full":
        other = _new_application("approved")
        db_session.add(HostelAllocation(application_id=other.id, bed_id=bed_ids[1], active=True))
        db_session.flush()
        db_session.get(HostelRoom, room_id).capacity = 1  # occupancy 1 >= capacity 1
    # Commit so the setup survives the service's rollback of a rejected request
    # (in tests commit only releases a SAVEPOINT).
    db_session.commit()

    before = _snapshot()
    resp = client.post(
        "/api/v1/hostel/allocations",
        json={"application_id": application_id, "bed_id": target_bed},
        headers=headers,
    )
    assert resp.status_code == expected_status, resp.text
    assert _snapshot() == before


@settings(**HOSTEL_SETTINGS)
@given(
    # (timestamp slot, active) per allocation; few slots force allocated_at ties
    specs=st.lists(
        st.tuples(st.integers(min_value=0, max_value=3), st.booleans()),
        min_size=0,
        max_size=8,
    ),
)
def test_property_21_listing_allocations_ordered_and_projected(
    client, users, auth_headers, db_session, specs
):
    # Feature: hostel-portal, Property 21: Listing allocations is ordered and projected correctly
    # **Validates: Requirements 8.1**
    from datetime import datetime, timedelta, timezone

    from app.models.hostel_allocation import HostelAllocation
    from app.models.hostel_application import HostelApplication
    from app.models.student import Student
    from app.models.user import User
    from conftest import make_extra_student

    headers = auth_headers(users["hostel_admin"].email)
    room = client.post(
        ROOMS_URL,
        json={
            "building": "Block-P21",
            "room_number": f"R{uuid.uuid4().hex[:10]}",
            "capacity": max(1, len(specs)),
        },
        headers=headers,
    )
    assert room.status_code == 201, room.text
    room_info = room.json()
    base = datetime(2030, 1, 1, tzinfo=timezone.utc)

    created = {}  # allocation id -> (expected fields, allocated_at)
    for i, (slot, active) in enumerate(specs):
        bed = client.post(
            f"{ROOMS_URL}/{room_info['id']}/beds", json={"bed_label": f"b{i}"}, headers=headers
        )
        assert bed.status_code == 201, bed.text
        student = make_extra_student(db_session)
        application = HostelApplication(student_id=student.id, status="approved")
        db_session.add(application)
        db_session.flush()
        stamp = base + timedelta(hours=slot)
        allocation = HostelAllocation(
            application_id=application.id,
            bed_id=bed.json()["id"],
            active=active,
            allocated_at=stamp,
        )
        db_session.add(allocation)
        db_session.flush()
        user = db_session.get(User, student.user_id)
        created[allocation.id] = (
            {
                "id": allocation.id,
                "application_id": application.id,
                "bed_id": bed.json()["id"],
                "room_building": room_info["building"],
                "room_number": room_info["room_number"],
                "bed_label": f"b{i}",
                "student_full_name": user.full_name,
                "student_roll_number": student.roll_number,
                "active": active,
            },
            stamp,
        )

    resp = client.get("/api/v1/hostel/allocations", headers=headers)
    assert resp.status_code == 200, resp.text
    listing = resp.json()

    # whole listing (including rows from earlier examples) is ordered
    parsed = [
        (datetime.fromisoformat(a["allocated_at"].replace("Z", "+00:00")), a["id"])
        for a in listing
    ]
    assert parsed == sorted(parsed, reverse=True)

    mine = [a for a in listing if a["id"] in created]
    expected_order = sorted(created, key=lambda k: (created[k][1], k), reverse=True)
    assert [a["id"] for a in mine] == expected_order
    for a in mine:
        expected, stamp = created[a["id"]]
        assert {k: a[k] for k in expected} == expected
        assert datetime.fromisoformat(a["allocated_at"].replace("Z", "+00:00")) == stamp


@settings(**HOSTEL_SETTINGS)
@given(
    flags=st.lists(st.booleans(), min_size=0, max_size=6),
    active_filter=st.sampled_from(["true", "false"]),
    bad_value=st.sampled_from(["maybe", "2", "yes please", "nope"]),
)
def test_property_14_allocations_active_filter_narrows_to_exact_subset(
    client, users, auth_headers, db_session, flags, active_filter, bad_value
):
    # Feature: hostel-portal, Property 14: Filters narrow results to exactly the matching subset
    # **Validates: Requirements 8.2**
    from app.models.hostel_allocation import HostelAllocation
    from app.models.hostel_application import HostelApplication
    from conftest import make_extra_student

    headers = auth_headers(users["hostel_admin"].email)
    room = client.post(
        ROOMS_URL,
        json={
            "building": "Block-P14A",
            "room_number": f"R{uuid.uuid4().hex[:10]}",
            "capacity": max(1, len(flags)),
        },
        headers=headers,
    )
    assert room.status_code == 201, room.text
    room_id = room.json()["id"]

    for i, active in enumerate(flags):
        bed = client.post(
            f"{ROOMS_URL}/{room_id}/beds", json={"bed_label": f"b{i}"}, headers=headers
        )
        assert bed.status_code == 201, bed.text
        student = make_extra_student(db_session)
        application = HostelApplication(student_id=student.id, status="approved")
        db_session.add(application)
        db_session.flush()
        db_session.add(
            HostelAllocation(
                application_id=application.id, bed_id=bed.json()["id"], active=active
            )
        )
        db_session.flush()
    db_session.commit()

    everything = client.get("/api/v1/hostel/allocations", headers=headers)
    assert everything.status_code == 200, everything.text
    all_rows = everything.json()
    want_active = active_filter == "true"

    filtered = client.get(
        "/api/v1/hostel/allocations", params={"active": active_filter}, headers=headers
    )
    assert filtered.status_code == 200, filtered.text
    got = filtered.json()
    assert all(a["active"] is want_active for a in got)
    assert {a["id"] for a in got} == {a["id"] for a in all_rows if a["active"] is want_active}
    assert len(got) == len({a["id"] for a in got})

    invalid = client.get(
        "/api/v1/hostel/allocations", params={"active": bad_value}, headers=headers
    )
    assert invalid.status_code == 422, invalid.text


@settings(**HOSTEL_SETTINGS)
@given(
    capacity=st.integers(min_value=1, max_value=4),
    bed_pick=st.integers(min_value=0, max_value=3),
    same_application=st.booleans(),
)
def test_property_24_release_then_reallocate_creates_new_row_and_keeps_history(
    client, db_session, users, auth_headers, capacity, bed_pick, same_application
):
    # Feature: hostel-portal, Property 24: Release then re-allocate creates a new row and keeps history
    # **Validates: Requirements 8.8**
    from conftest import make_extra_student
    from app.models.hostel_allocation import HostelAllocation
    from app.models.hostel_application import HostelApplication

    headers = auth_headers(users["hostel_admin"].email)
    room = client.post(
        ROOMS_URL,
        json={
            "building": "Block-P24",
            "room_number": f"R{uuid.uuid4().hex[:10]}",
            "capacity": capacity,
        },
        headers=headers,
    )
    assert room.status_code == 201, room.text
    room_id = room.json()["id"]
    bed_ids = []
    for i in range(capacity):
        b = client.post(
            f"{ROOMS_URL}/{room_id}/beds", json={"bed_label": f"B{i}"}, headers=headers
        )
        assert b.status_code == 201, b.text
        bed_ids.append(b.json()["id"])
    bed_id = bed_ids[bed_pick % capacity]

    first_student = make_extra_student(db_session)
    first_app = HostelApplication(student_id=first_student.id, status="approved")
    db_session.add(first_app)
    db_session.flush()

    created = client.post(
        "/api/v1/hostel/allocations",
        json={"application_id": first_app.id, "bed_id": bed_id},
        headers=headers,
    )
    assert created.status_code == 201, created.text
    first_id = created.json()["id"]

    released = client.patch(
        f"/api/v1/hostel/allocations/{first_id}", json={"active": False}, headers=headers
    )
    assert released.status_code == 200, released.text
    assert released.json()["active"] is False

    if same_application:
        second_app = first_app
    else:
        second_student = make_extra_student(db_session)
        second_app = HostelApplication(student_id=second_student.id, status="approved")
        db_session.add(second_app)
        db_session.flush()

    again = client.post(
        "/api/v1/hostel/allocations",
        json={"application_id": second_app.id, "bed_id": bed_id},
        headers=headers,
    )
    assert again.status_code == 201, again.text
    body = again.json()
    assert body["id"] != first_id
    assert body["active"] is True
    assert body["bed_id"] == bed_id
    assert body["application_id"] == second_app.id

    db_session.expire_all()
    original = db_session.get(HostelAllocation, first_id)
    assert original is not None
    assert original.active is False
    assert original.application_id == first_app.id
    assert original.bed_id == bed_id
    new_row = db_session.get(HostelAllocation, body["id"])
    assert new_row is not None and new_row.active is True
    rows = db_session.query(HostelAllocation).filter(HostelAllocation.bed_id == bed_id).all()
    assert len(rows) == 2
    assert sum(1 for r in rows if r.active) == 1


@settings(**HOSTEL_SETTINGS)
@given(
    app_status=st.sampled_from(["approved", "approved", "rejected", "pending"]),
    flagged_unavailable=st.booleans(),
    other_beds=st.integers(min_value=0, max_value=2),
)
def test_property_22_release_updates_state_and_bed_reported_status(
    client, users, auth_headers, db_session, app_status, flagged_unavailable, other_beds
):
    # Feature: hostel-portal, Property 22: Releasing an Active_Allocation updates its state and the bed's reported status
    # **Validates: Requirements 8.3, 8.4**
    from app.models.hostel_allocation import HostelAllocation
    from app.models.hostel_application import HostelApplication
    from app.models.hostel_bed import HostelBed
    from conftest import make_extra_student

    headers = auth_headers(users["hostel_admin"].email)
    room = client.post(
        ROOMS_URL,
        json={
            "building": "Block-P22",
            "room_number": f"R{uuid.uuid4().hex[:10]}",
            "capacity": 1 + other_beds,
        },
        headers=headers,
    )
    assert room.status_code == 201, room.text
    room_id = room.json()["id"]
    bed_ids = []
    for i in range(1 + other_beds):
        b = client.post(
            f"{ROOMS_URL}/{room_id}/beds", json={"bed_label": f"b{i}"}, headers=headers
        )
        assert b.status_code == 201, b.text
        bed_ids.append(b.json()["id"])
    target_bed = bed_ids[0]

    student = make_extra_student(db_session)
    application = HostelApplication(student_id=student.id, status=app_status)
    db_session.add(application)
    db_session.flush()
    allocation = HostelAllocation(application_id=application.id, bed_id=target_bed, active=True)
    db_session.add(allocation)
    db_session.flush()
    if flagged_unavailable:
        # The API forbids flagging an allocated bed, so set the flag directly.
        db_session.get(HostelBed, target_bed).is_unavailable = True
    db_session.commit()
    allocation_id = allocation.id
    application_id = application.id

    def bed_view():
        r = client.get(f"{ROOMS_URL}/{room_id}", headers=headers)
        assert r.status_code == 200, r.text
        return next(b for b in r.json()["beds"] if b["id"] == target_bed)

    assert bed_view()["status"] == "occupied"

    resp = client.patch(
        f"/api/v1/hostel/allocations/{allocation_id}", json={"active": False}, headers=headers
    )
    assert resp.status_code == 200, resp.text
    assert resp.json()["id"] == allocation_id
    assert resp.json()["active"] is False

    db_session.expire_all()
    row = db_session.get(HostelAllocation, allocation_id)
    assert row is not None and row.active is False
    assert db_session.get(HostelApplication, application_id).status == app_status

    view = bed_view()
    assert view["is_unavailable"] is flagged_unavailable
    assert view["status"] == ("unavailable" if flagged_unavailable else "available")


@settings(**HOSTEL_SETTINGS)
@given(
    via_api=st.booleans(),
    repeats=st.integers(min_value=1, max_value=3),
)
def test_property_23_released_allocation_cannot_be_released_again(
    client, users, auth_headers, db_session, via_api, repeats
):
    # Feature: hostel-portal, Property 23: An already-released allocation cannot be released again
    # **Validates: Requirements 8.6**
    from sqlalchemy import select

    from app.models.hostel_allocation import HostelAllocation
    from app.models.hostel_application import HostelApplication
    from conftest import make_extra_student

    headers = auth_headers(users["hostel_admin"].email)
    room = client.post(
        ROOMS_URL,
        json={
            "building": "Block-P23",
            "room_number": f"R{uuid.uuid4().hex[:10]}",
            "capacity": 1,
        },
        headers=headers,
    )
    assert room.status_code == 201, room.text
    bed = client.post(
        f"{ROOMS_URL}/{room.json()['id']}/beds", json={"bed_label": "b0"}, headers=headers
    )
    assert bed.status_code == 201, bed.text
    bed_id = bed.json()["id"]
    student = make_extra_student(db_session)
    application = HostelApplication(student_id=student.id, status="approved")
    db_session.add(application)
    db_session.flush()

    if via_api:
        created = client.post(
            "/api/v1/hostel/allocations",
            json={"application_id": application.id, "bed_id": bed_id},
            headers=headers,
        )
        assert created.status_code == 201, created.text
        allocation_id = created.json()["id"]
        first = client.patch(
            f"/api/v1/hostel/allocations/{allocation_id}", json={"active": False}, headers=headers
        )
        assert first.status_code == 200, first.text
        assert first.json()["active"] is False
    else:
        allocation = HostelAllocation(
            application_id=application.id, bed_id=bed_id, active=False
        )
        db_session.add(allocation)
        db_session.flush()
        allocation_id = allocation.id
    db_session.commit()

    def _snapshot():
        db_session.expire_all()
        rows = db_session.scalars(
            select(HostelAllocation).order_by(HostelAllocation.id)
        ).all()
        return [(r.id, r.application_id, r.bed_id, r.active, r.allocated_at) for r in rows]

    before = _snapshot()
    listing_before = client.get("/api/v1/hostel/allocations", headers=headers).json()
    for _ in range(repeats):
        resp = client.patch(
            f"/api/v1/hostel/allocations/{allocation_id}", json={"active": False}, headers=headers
        )
        assert resp.status_code == 409, resp.text
        assert _snapshot() == before
    assert client.get("/api/v1/hostel/allocations", headers=headers).json() == listing_before


@settings(**HOSTEL_SETTINGS)
@given(
    # (timestamp slot, status, has active allocation, has assignee, has resolution note)
    specs=st.lists(
        st.tuples(
            st.integers(min_value=0, max_value=3),
            st.sampled_from(["open", "in_progress", "resolved"]),
            st.booleans(),
            st.booleans(),
            st.booleans(),
        ),
        min_size=0,
        max_size=8,
    ),
)
def test_property_25_complaint_list_ordered_and_projected(
    client, users, auth_headers, db_session, specs
):
    # Feature: hostel-portal, Property 25: Complaint list is ordered and projected correctly
    # **Validates: Requirements 9.1, 9.2**
    from datetime import datetime, timedelta, timezone

    from app.models.complaint import Complaint
    from app.models.hostel_allocation import HostelAllocation
    from app.models.hostel_application import HostelApplication
    from app.models.user import User
    from conftest import make_extra_student

    headers = auth_headers(users["hostel_admin"].email)
    admin = users["hostel_admin"]
    room = client.post(
        ROOMS_URL,
        json={
            "building": "Block-P25",
            "room_number": f"R{uuid.uuid4().hex[:10]}",
            "capacity": max(1, len(specs)),
        },
        headers=headers,
    )
    assert room.status_code == 201, room.text
    room_info = room.json()
    base = datetime(2031, 1, 1, tzinfo=timezone.utc)

    created = {}  # complaint id -> (expected fields, created_at)
    for i, (slot, c_status, allocated, assigned, noted) in enumerate(specs):
        student = make_extra_student(db_session)
        user = db_session.get(User, student.user_id)
        room_number = bed_label = None
        if allocated:
            bed = client.post(
                f"{ROOMS_URL}/{room_info['id']}/beds",
                json={"bed_label": f"b{i}"},
                headers=headers,
            )
            assert bed.status_code == 201, bed.text
            application = HostelApplication(student_id=student.id, status="approved")
            db_session.add(application)
            db_session.flush()
            db_session.add(
                HostelAllocation(
                    application_id=application.id, bed_id=bed.json()["id"], active=True
                )
            )
            room_number, bed_label = room_info["room_number"], f"b{i}"
        stamp = base + timedelta(hours=slot)
        resolved_at = stamp + timedelta(days=1) if c_status == "resolved" else None
        complaint = Complaint(
            student_id=student.id,
            status=c_status,
            description=f"Fictional complaint {i} {uuid.uuid4().hex[:6]}",
            created_at=stamp,
            assigned_to_user_id=admin.id if assigned else None,
            resolved_at=resolved_at,
            resolution_note=f"note {i}" if noted else None,
        )
        db_session.add(complaint)
        db_session.flush()
        created[complaint.id] = (
            {
                "id": complaint.id,
                "status": c_status,
                "description": complaint.description,
                "student_full_name": user.full_name,
                "student_roll_number": student.roll_number,
                "room_number": room_number,
                "bed_label": bed_label,
                "assigned_to": (
                    {"id": admin.id, "full_name": admin.full_name} if assigned else None
                ),
                "resolution_note": f"note {i}" if noted else None,
            },
            stamp,
            resolved_at,
        )

    resp = client.get("/api/v1/hostel/complaints", headers=headers)
    assert resp.status_code == 200, resp.text
    listing = resp.json()

    def _ts(value):
        return datetime.fromisoformat(value.replace("Z", "+00:00"))

    # whole listing (including rows from earlier examples) is ordered
    parsed = [(_ts(c["created_at"]), c["id"]) for c in listing]
    assert parsed == sorted(parsed, reverse=True)

    mine = [c for c in listing if c["id"] in created]
    expected_order = sorted(created, key=lambda k: (created[k][1], k), reverse=True)
    assert [c["id"] for c in mine] == expected_order
    for c in mine:
        expected, stamp, resolved_at = created[c["id"]]
        assert {k: c[k] for k in expected} == expected
        assert _ts(c["created_at"]) == stamp
        if resolved_at is None:
            assert c["resolved_at"] is None
        else:
            assert _ts(c["resolved_at"]) == resolved_at

import itertools as _p26_itertools
_p26_counter = _p26_itertools.count(1)
@settings(**HOSTEL_SETTINGS)
@given(
    status=st.sampled_from(["open", "in_progress", "resolved"]),
    note=st.one_of(st.none(), st.text(alphabet="abcdefghij ", min_size=1, max_size=30).map(str.strip).filter(bool)),
    initial=st.sampled_from(["none", "admin"]),
    target=st.sampled_from(["null", "same", "other"]),
)
def test_property_26_assigning_complaint_changes_only_assignee(
    client, db_session, users, auth_headers, status, note, initial, target
):
    # Feature: hostel-portal, Property 26: Assigning a complaint changes only the assignee
    # **Validates: Requirements 9.5, 9.6**
    from datetime import datetime, timezone
    from app.models.complaint import Complaint
    from app.models.user import User
    n = next(_p26_counter)
    other = User(
        email=f"p26.admin.{n}.{uuid.uuid4().hex[:6]}@example.test",
        password_hash="not-a-real-hash",
        role="hostel_admin",
        full_name=f"P26 Warden {n}",
    )
    db_session.add(other)
    db_session.flush()
    admin = users["hostel_admin"]
    resolved_at = datetime(2025, 1, 2, 3, 4, 5, tzinfo=timezone.utc) if status == "resolved" else None
    complaint = Complaint(
        student_id=users["student_a"].student.id,
        status=status,
        description=f"P26 complaint {n}",
        assigned_to_user_id=admin.id if initial == "admin" else None,
        resolved_at=resolved_at,
        resolution_note=note if status == "resolved" else None,
    )
    db_session.add(complaint)
    db_session.flush()
    before = (complaint.status, complaint.resolved_at, complaint.resolution_note)
    new_id = {"null": None, "same": admin.id, "other": other.id}[target]
    resp = client.patch(
        f"/api/v1/hostel/complaints/{complaint.id}",
        json={"assigned_to_user_id": new_id},
        headers=auth_headers(admin.email),
    )
    assert resp.status_code == 200, resp.text
    body = resp.json()
    if new_id is None:
        assert body["assigned_to"] is None
    else:
        assert body["assigned_to"]["id"] == new_id
    assert body["status"] == before[0]
    assert body["resolution_note"] == before[2]
    assert (body["resolved_at"] is None) == (before[1] is None)
    db_session.expire_all()
    stored = db_session.get(Complaint, complaint.id)
    assert stored.assigned_to_user_id == new_id
    assert (stored.status, stored.resolved_at, stored.resolution_note) == before


@settings(**HOSTEL_SETTINGS)
@given(
    kind=st.sampled_from(["missing", "student", "faculty"]),
    missing_id=st.integers(min_value=10_000_000, max_value=2_000_000_000),
    initially_assigned=st.booleans(),
    complaint_status=st.sampled_from(["open", "in_progress"]),
    with_status_change=st.booleans(),
)
def test_property_27_invalid_assignee_rejected_without_side_effects(
    client, users, auth_headers, db_session, kind, missing_id, initially_assigned,
    complaint_status, with_status_change
):
    # Feature: hostel-portal, Property 27: An invalid assignee is always rejected without side effects
    # **Validates: Requirements 9.7**
    from sqlalchemy import select
    from app.models.complaint import Complaint
    headers = auth_headers(users["hostel_admin"].email)
    complaint = Complaint(
        student_id=users["student_a"].student.id,
        status=complaint_status,
        description="P27 complaint",
        assigned_to_user_id=users["hostel_admin"].id if initially_assigned else None,
    )
    db_session.add(complaint)
    db_session.flush()
    complaint_id = complaint.id
    db_session.commit()
    if kind == "missing":
        bad_id = missing_id
    elif kind == "student":
        bad_id = users["student_a"].id
    else:
        bad_id = users["faculty"].id
    def _snapshot():
        db_session.expire_all()
        rows = db_session.scalars(select(Complaint).order_by(Complaint.id)).all()
        return [
            (r.id, r.student_id, r.status, r.description, r.assigned_to_user_id,
             r.resolved_at, r.resolution_note)
            for r in rows
        ]
    before = _snapshot()
    listing_before = client.get("/api/v1/hostel/complaints", headers=headers).json()
    body = {"assigned_to_user_id": bad_id}
    if with_status_change:
        body["status"] = "resolved"
        body["resolution_note"] = "should not be stored"
    resp = client.patch(
        f"/api/v1/hostel/complaints/{complaint_id}", json=body, headers=headers
    )
    assert resp.status_code == 422, resp.text
    assert _snapshot() == before
    assert client.get("/api/v1/hostel/complaints", headers=headers).json() == listing_before


_P28_INITIAL = ["open", "in_progress"]
_P28_TARGETS = ["open", "in_progress", "resolved"]


@settings(**HOSTEL_SETTINGS)
@given(
    initial=st.sampled_from(_P28_INITIAL + ["resolved"]),
    target=st.sampled_from(_P28_TARGETS),
    note=st.one_of(st.none(), st.text(alphabet="abcdefg hij", min_size=1, max_size=40)),
)
def test_property_28_complaint_status_transitions_follow_fixed_workflow(
    client, users, auth_headers, db_session, initial, target, note
):
    # Feature: hostel-portal, Property 28: Complaint status transitions follow the fixed workflow
    # **Validates: Requirements 9.8, 9.9, 9.10, 9.11**
    from datetime import datetime, timezone

    from app.models.complaint import Complaint
    from conftest import make_extra_student

    headers = auth_headers(users["hostel_admin"].email)
    student = make_extra_student(db_session)
    complaint = Complaint(
        student_id=student.id,
        status=initial,
        description="p28 complaint",
        resolved_at=datetime(2020, 1, 1, tzinfo=timezone.utc) if initial == "resolved" else None,
        resolution_note="old note" if initial == "resolved" else None,
    )
    db_session.add(complaint)
    db_session.commit()
    complaint_id = complaint.id

    def _row():
        db_session.expire_all()
        c = db_session.get(Complaint, complaint_id)
        return (c.status, c.resolved_at, c.resolution_note, c.assigned_to_user_id)

    before = _row()
    body = {"status": target}
    if target == "resolved" and note is not None:
        body["resolution_note"] = note
    resp = client.patch(f"/api/v1/hostel/complaints/{complaint_id}", json=body, headers=headers)

    if initial == "resolved" and target != "open":
        assert resp.status_code == 409, resp.text
        assert _row() == before
    elif target == "open" or target == initial:
        assert resp.status_code == 422, resp.text
        assert _row() == before
    elif target == "in_progress":
        assert initial == "open"
        assert resp.status_code == 200, resp.text
        assert resp.json()["status"] == "in_progress"
        assert resp.json()["resolved_at"] is None
        assert _row()[0] == "in_progress"
    else:
        assert target == "resolved"
        assert resp.status_code == 200, resp.text
        status_, resolved_at, stored_note, _ = _row()
        assert status_ == "resolved"
        assert resolved_at is not None
        assert abs((datetime.now(timezone.utc) - resolved_at).total_seconds()) < 120
        assert stored_note == (note.strip() if note is not None else None) or (
            note is not None and note.strip() == "" and stored_note is None
        )
        assert resp.json()["status"] == "resolved"
        assert resp.json()["resolved_at"] is not None


_p29_path_st = st.sampled_from([["in_progress"], ["resolved"], ["in_progress", "resolved"]])
_p29_note_st = st.one_of(
    st.none(),
    st.text(alphabet="abcdefghij", min_size=1, max_size=30),
)


@settings(**HOSTEL_SETTINGS)
@given(
    path=_p29_path_st,
    note=_p29_note_st,
    n_other=st.integers(min_value=0, max_value=2),
)
def test_property_29_complaint_status_change_visible_to_student(
    client, users, auth_headers, db_session, path, note, n_other
):
    # Feature: hostel-portal, Property 29: A complaint's status change is immediately visible to the student
    # **Validates: Requirements 9.14**
    from app.models.complaint import Complaint

    student = users["student_a"].student
    own = Complaint(student_id=student.id, description=f"p29 {uuid.uuid4().hex}")
    others = [
        Complaint(student_id=users["student_b"].student.id, description=f"p29o {uuid.uuid4().hex}")
        for _ in range(n_other)
    ]
    db_session.add_all([own, *others])
    db_session.flush()
    own_id = own.id
    other_ids = {o.id for o in others}

    admin_h = auth_headers(users["hostel_admin"].email)
    student_h = auth_headers(users["student_a"].email)

    def student_view():
        resp = client.get("/api/v1/students/me/complaints", headers=student_h)
        assert resp.status_code == 200, resp.text
        return {c["id"]: c for c in resp.json()}

    assert student_view()[own_id]["status"] == "open"
    for new_status in path:
        body = {"status": new_status}
        if note is not None and new_status == "resolved":
            body["resolution_note"] = note
        resp = client.patch(
            f"/api/v1/hostel/complaints/{own_id}", json=body, headers=admin_h
        )
        assert resp.status_code == 200, resp.text
        assert resp.json()["status"] == new_status
        view = student_view()
        assert view[own_id]["status"] == new_status
        assert not (other_ids & set(view))

_p14c_status_st = st.sampled_from(["open", "in_progress", "resolved"])


@settings(**HOSTEL_SETTINGS)
@given(
    statuses=st.lists(_p14c_status_st, min_size=0, max_size=8),
    flt=_p14c_status_st,
)
def test_property_14_complaints_status_filter_returns_exact_subset(
    client, users, auth_headers, db_session, statuses, flt
):
    # Feature: hostel-portal, Property 14: Filters narrow results to exactly the matching subset
    # **Validates: Requirements 9.3**
    from datetime import datetime, timezone

    from app.models.complaint import Complaint

    headers = auth_headers(users["hostel_admin"].email)
    created = {}
    for i, s in enumerate(statuses):
        c = Complaint(
            student_id=users["student_a"].student.id,
            status=s,
            description=f"p14c complaint {i} {uuid.uuid4().hex[:6]}",
            resolved_at=datetime(2030, 1, 1, tzinfo=timezone.utc) if s == "resolved" else None,
        )
        db_session.add(c)
        db_session.flush()
        created[c.id] = s
    db_session.commit()

    url = "/api/v1/hostel/complaints"
    all_resp = client.get(url, headers=headers)
    assert all_resp.status_code == 200, all_resp.text
    all_rows = all_resp.json()
    for cid, s in created.items():
        assert any(r["id"] == cid and r["status"] == s for r in all_rows)

    resp = client.get(url, params={"status": flt}, headers=headers)
    assert resp.status_code == 200, resp.text
    got = resp.json()
    assert all(r["status"] == flt for r in got)
    assert {r["id"] for r in got} == {r["id"] for r in all_rows if r["status"] == flt}
    assert [r["id"] for r in got] == [r["id"] for r in all_rows if r["status"] == flt]


@settings(**HOSTEL_SETTINGS)
@given(bad=st.text(alphabet="abcdefghijklmnopqrstuvwxyz_-0123456789", min_size=1, max_size=15))
def test_property_14_complaints_invalid_status_filter_is_422(client, users, auth_headers, bad):
    # Feature: hostel-portal, Property 14: Filters narrow results (invalid value)
    # **Validates: Requirements 9.3**
    if bad in ("open", "in_progress", "resolved"):
        return
    resp = client.get(
        "/api/v1/hostel/complaints",
        params={"status": bad},
        headers=auth_headers(users["hostel_admin"].email),
    )
    assert resp.status_code == 422, resp.text


_p30_text_st = st.text(alphabet="abcdefg HIJ.,-1", min_size=1, max_size=60).filter(
    lambda s: s.strip() != ""
)
_p30_pad_st = st.text(alphabet=" \t", max_size=3)
_p30_extra_st = st.fixed_dictionaries(
    {},
    optional={
        "posted_by_user_id": st.integers(min_value=1, max_value=1_000_000),
        "author_id": st.integers(min_value=1, max_value=1_000_000),
        "course_id": st.integers(min_value=1, max_value=1_000_000),
    },
)


@settings(**HOSTEL_SETTINGS)
@given(
    title=_p30_text_st,
    body=_p30_text_st,
    pad_l=_p30_pad_st,
    pad_r=_p30_pad_st,
    extras=_p30_extra_st,
    spoof_as_other=st.booleans(),
)
def test_property_30_valid_hostel_announcement_created_with_derived_author_no_course(
    client, users, auth_headers, db_session, title, body, pad_l, pad_r, extras, spoof_as_other
):
    # Feature: hostel-portal, Property 30: A valid hostel announcement is always created with a derived author and no course
    # **Validates: Requirements 10.1, 10.5**
    from sqlalchemy import select
    from app.models.announcement import Announcement

    headers = auth_headers(users["hostel_admin"].email)
    admin_id = users["hostel_admin"].id
    extras = dict(extras)
    if spoof_as_other:
        extras["posted_by_user_id"] = users["faculty"].id

    def _count():
        db_session.expire_all()
        return len(db_session.scalars(select(Announcement)).all())

    before = _count()
    payload = {"title": f"{pad_l}{title}{pad_r}", "body": f"{pad_l}{body}{pad_r}", **extras}
    resp = client.post("/api/v1/hostel/announcements", json=payload, headers=headers)

    if extras:
        # Client-supplied author/course fields are never accepted (strict schema).
        assert resp.status_code == 422, resp.text
        assert _count() == before
        return

    assert resp.status_code == 201, resp.text
    out = resp.json()
    assert out["title"] == title.strip()
    assert out["body"] == body.strip()
    assert _count() == before + 1
    db_session.expire_all()
    stored = db_session.get(Announcement, out["id"])
    assert stored.course_id is None
    assert stored.posted_by_user_id == admin_id
    assert stored.title == title.strip()
    assert stored.body == body.strip()

@settings(**HOSTEL_SETTINGS)
@given(offsets=st.lists(st.integers(min_value=0, max_value=4), min_size=0, max_size=8))
def test_property_31_hostel_announcement_list_ordered_and_visible_to_students(
    client, users, auth_headers, db_session, offsets
):
    # Feature: hostel-portal, Property 31: Hostel announcement list is ordered correctly and visible to students
    # **Validates: Requirements 10.2, 10.3**
    from datetime import datetime, timedelta, timezone
    from app.models.announcement import Announcement
    base = datetime(2030, 1, 1, tzinfo=timezone.utc)
    author_id = users["hostel_admin"].id
    tag = uuid.uuid4().hex
    rows = [
        Announcement(
            course_id=None,
            posted_by_user_id=author_id,
            title=f"p31 {tag} {i}",
            body=f"body {i}",
            created_at=base + timedelta(minutes=off),
        )
        for i, off in enumerate(offsets)
    ]
    db_session.add_all(rows)
    db_session.flush()
    mine = {r.id: r for r in rows}
    admin_h = auth_headers(users["hostel_admin"].email)
    resp = client.get("/api/v1/hostel/announcements", headers=admin_h)
    assert resp.status_code == 200, resp.text
    listed = [a for a in resp.json() if a["id"] in mine]
    assert {a["id"] for a in listed} == set(mine)
    expected = sorted(mine.values(), key=lambda r: (r.created_at, r.id), reverse=True)
    assert [a["id"] for a in listed] == [r.id for r in expected]
    for key in ("student_a", "student_b"):
        sresp = client.get(
            "/api/v1/students/me/announcements?limit=100",
            headers=auth_headers(users[key].email),
        )
        assert sresp.status_code == 200, sresp.text
        visible = {a["id"]: a for a in sresp.json()}
        for aid, row in mine.items():
            assert aid in visible
            assert visible[aid]["title"] == row.title
            assert visible[aid]["course_code"] is None


_p32_blank_st = st.text(alphabet=" \t\n\r", min_size=0, max_size=30)
_p32_title_ok = st.text(alphabet="abcdefghij ", min_size=1, max_size=20).filter(lambda s: s.strip())
_p32_long_title = st.integers(min_value=201, max_value=260).map(lambda n: "t" * n)
_p32_long_body = st.integers(min_value=5001, max_value=5100).map(lambda n: "b" * n)


@settings(**HOSTEL_SETTINGS)
@given(
    bad_field=st.sampled_from(["title", "body"]),
    kind=st.sampled_from(["blank", "too_long"]),
    blank=_p32_blank_st,
    long_title=_p32_long_title,
    long_body=_p32_long_body,
    good=_p32_title_ok,
)
def test_property_32_invalid_announcement_text_is_rejected_without_side_effects(
    client, users, auth_headers, bad_field, kind, blank, long_title, long_body, good
):
    # Feature: hostel-portal, Property 32: Invalid announcement text is always rejected without side effects
    # **Validates: Requirements 10.4**
    headers = auth_headers(users["hostel_admin"].email)
    url = "/api/v1/hostel/announcements"
    before = client.get(url, headers=headers).json()
    bad = blank if kind == "blank" else (long_title if bad_field == "title" else long_body)
    payload = {"title": good, "body": good}
    payload[bad_field] = bad
    resp = client.post(url, json=payload, headers=headers)
    assert resp.status_code == 422, resp.text
    assert client.get(url, headers=headers).json() == before


@settings(**HOSTEL_SETTINGS)
@given(
    specs=st.lists(
        st.tuples(
            st.sampled_from(["pending", "approved", "rejected"]),
            st.sampled_from(["none", "active", "released", "released_then_active"]),
        ),
        min_size=0,
        max_size=6,
    ),
)
def test_property_33_approved_unallocated_count_matches_applications_without_active_allocation(
    client, users, auth_headers, db_session, specs
):
    # Feature: hostel-portal, Property 33: Approved-unallocated count matches applications with no active allocation
    # **Validates: Requirements 11.3**
    from app.models.hostel_allocation import HostelAllocation
    from app.models.hostel_application import HostelApplication
    from app.models.hostel_bed import HostelBed
    from app.models.hostel_room import HostelRoom
    from conftest import make_extra_student

    headers = auth_headers(users["hostel_admin"].email)
    dashboard_url = "/api/v1/hostel/dashboard"

    def dashboard_value():
        r = client.get(dashboard_url, headers=headers)
        assert r.status_code == 200, r.text
        return r.json()["approved_unallocated_applications"]

    baseline = dashboard_value()

    room = HostelRoom(
        building="Block-P33", room_number=f"R{uuid.uuid4().hex[:10]}", capacity=20
    )
    db_session.add(room)
    db_session.flush()

    def new_bed(idx):
        bed = HostelBed(room_id=room.id, bed_label=f"b{idx}")
        db_session.add(bed)
        db_session.flush()
        return bed.id

    bed_counter = 0
    expected_added = 0
    for status, mode in specs:
        student = make_extra_student(db_session)
        application = HostelApplication(student_id=student.id, status=status)
        db_session.add(application)
        db_session.flush()
        has_active = mode in ("active", "released_then_active")
        if mode in ("released", "released_then_active"):
            db_session.add(
                HostelAllocation(
                    application_id=application.id, bed_id=new_bed(bed_counter), active=False
                )
            )
            bed_counter += 1
        if has_active:
            db_session.add(
                HostelAllocation(
                    application_id=application.id, bed_id=new_bed(bed_counter), active=True
                )
            )
            bed_counter += 1
        db_session.flush()
        if status == "approved" and not has_active:
            expected_added += 1
    db_session.commit()

    assert dashboard_value() == baseline + expected_added


@settings(**HOSTEL_SETTINGS)
@given(
    rooms=st.lists(
        st.lists(
            st.sampled_from(["available", "occupied", "unavailable", "released"]),
            min_size=0,
            max_size=4,
        ),
        min_size=0,
        max_size=3,
    ),
)
def test_property_34_dashboard_total_beds_equals_sum_of_status_counts(
    client, users, auth_headers, db_session, rooms
):
    # Feature: hostel-portal, Property 34: Total beds always equals the sum of the three status counts
    # **Validates: Requirements 11.5**
    from app.models.hostel_allocation import HostelAllocation
    from app.models.hostel_application import HostelApplication
    from conftest import make_extra_student

    headers = auth_headers(users["hostel_admin"].email)
    for states in rooms:
        room = client.post(
            ROOMS_URL,
            json={
                "building": "Block-P34",
                "room_number": f"R{uuid.uuid4().hex[:10]}",
                "capacity": max(1, len(states)),
            },
            headers=headers,
        )
        assert room.status_code == 201, room.text
        room_id = room.json()["id"]
        for i, state in enumerate(states):
            bed = client.post(
                f"{ROOMS_URL}/{room_id}/beds", json={"bed_label": f"b{i}"}, headers=headers
            )
            assert bed.status_code == 201, bed.text
            bed_id = bed.json()["id"]
            if state in ("occupied", "released"):
                student = make_extra_student(db_session)
                application = HostelApplication(student_id=student.id, status="approved")
                db_session.add(application)
                db_session.flush()
                db_session.add(
                    HostelAllocation(
                        application_id=application.id,
                        bed_id=bed_id,
                        active=(state == "occupied"),
                    )
                )
                db_session.flush()
            if state == "unavailable":
                r = client.patch(
                    f"/api/v1/hostel/beds/{bed_id}",
                    json={"is_unavailable": True},
                    headers=headers,
                )
                assert r.status_code == 200, r.text

        dash = client.get("/api/v1/hostel/dashboard", headers=headers)
        assert dash.status_code == 200, dash.text
        d = dash.json()
        assert d["total_beds"] == (
            d["available_beds"] + d["occupied_beds"] + d["unavailable_beds"]
        )

    dash = client.get("/api/v1/hostel/dashboard", headers=headers)
    assert dash.status_code == 200, dash.text
    d = dash.json()
    assert d["total_beds"] == d["available_beds"] + d["occupied_beds"] + d["unavailable_beds"]


@settings(**HOSTEL_SETTINGS)
@given(
    capacity=st.integers(min_value=1, max_value=4),
    bed_pick=st.integers(min_value=0, max_value=3),
    flagged_unavailable=st.booleans(),
)
def test_property_35_dashboard_counts_move_by_exactly_one_on_allocate_and_release(
    client, db_session, users, auth_headers, capacity, bed_pick, flagged_unavailable
):
    # Feature: hostel-portal, Property 35: Dashboard counts move by exactly one on allocate and release
    # **Validates: Requirements 11.6, 11.7**
    from app.models.hostel_application import HostelApplication
    from app.models.hostel_bed import HostelBed
    from conftest import make_extra_student

    headers = auth_headers(users["hostel_admin"].email)
    room = client.post(
        ROOMS_URL,
        json={
            "building": "Block-P35",
            "room_number": f"R{uuid.uuid4().hex[:10]}",
            "capacity": capacity,
        },
        headers=headers,
    )
    assert room.status_code == 201, room.text
    room_id = room.json()["id"]
    bed_ids = []
    for i in range(capacity):
        b = client.post(
            f"{ROOMS_URL}/{room_id}/beds", json={"bed_label": f"B{i}"}, headers=headers
        )
        assert b.status_code == 201, b.text
        bed_ids.append(b.json()["id"])
    bed_id = bed_ids[bed_pick % capacity]

    student = make_extra_student(db_session)
    application = HostelApplication(student_id=student.id, status="approved")
    db_session.add(application)
    db_session.commit()

    def dash():
        r = client.get("/api/v1/hostel/dashboard", headers=headers)
        assert r.status_code == 200, r.text
        return r.json()

    keys = ("available_beds", "occupied_beds", "unavailable_beds", "approved_unallocated_applications")

    before = dash()
    created = client.post(
        "/api/v1/hostel/allocations",
        json={"application_id": application.id, "bed_id": bed_id},
        headers=headers,
    )
    assert created.status_code == 201, created.text
    allocation_id = created.json()["id"]
    after = dash()
    assert after["available_beds"] == before["available_beds"] - 1
    assert after["occupied_beds"] == before["occupied_beds"] + 1
    assert after["approved_unallocated_applications"] == before["approved_unallocated_applications"] - 1
    assert after["unavailable_beds"] == before["unavailable_beds"]
    assert after["total_beds"] == before["total_beds"]

    if flagged_unavailable:
        # The API forbids flagging an allocated bed, so set the flag directly.
        db_session.get(HostelBed, bed_id).is_unavailable = True
        db_session.commit()
    before_release = dash()
    released = client.patch(
        f"/api/v1/hostel/allocations/{allocation_id}", json={"active": False}, headers=headers
    )
    assert released.status_code == 200, released.text
    after_release = dash()
    assert after_release["occupied_beds"] == before_release["occupied_beds"] - 1
    if flagged_unavailable:
        assert after_release["unavailable_beds"] == before_release["unavailable_beds"] + 1
        assert after_release["available_beds"] == before_release["available_beds"]
    else:
        assert after_release["available_beds"] == before_release["available_beds"] + 1
        assert after_release["unavailable_beds"] == before_release["unavailable_beds"]
    assert after_release["total_beds"] == before_release["total_beds"]


_p36_op_st = st.tuples(
    st.sampled_from(
        [
            "create_room", "create_bed", "bed_overflow", "toggle_unavailable",
            "toggle_missing_bed", "approve", "reject", "reject_no_reason",
            "review_again", "complaint_progress", "complaint_resolve", "complaint_bad",
        ]
    ),
    st.integers(min_value=0, max_value=1000),
)


@settings(**HOSTEL_SETTINGS)
@given(ops=st.lists(_p36_op_st, min_size=1, max_size=12))
def test_property_36_dashboard_counts_never_drift_from_the_database(
    client, users, auth_headers, db_session, ops
):
    # Feature: hostel-portal, Property 36: The dashboard never drifts from the database
    # **Validates: Requirements 11.8, 11.9**
    from sqlalchemy import select

    from app.models.complaint import Complaint
    from app.models.hostel_allocation import HostelAllocation
    from app.models.hostel_application import HostelApplication
    from app.models.hostel_bed import HostelBed
    from app.models.hostel_room import HostelRoom
    from conftest import make_extra_student

    headers = auth_headers(users["hostel_admin"].email)

    def dash():
        r = client.get("/api/v1/hostel/dashboard", headers=headers)
        assert r.status_code == 200, r.text
        return r.json()

    def db_counts():
        db_session.expire_all()
        active_beds = {
            a.bed_id for a in db_session.scalars(select(HostelAllocation)).all() if a.active
        }
        active_apps = {
            a.application_id
            for a in db_session.scalars(select(HostelAllocation)).all()
            if a.active
        }
        beds = db_session.scalars(select(HostelBed)).all()
        occupied = sum(1 for b in beds if b.id in active_beds)
        unavailable = sum(1 for b in beds if b.id not in active_beds and b.is_unavailable)
        apps = db_session.scalars(select(HostelApplication)).all()
        complaints = db_session.scalars(select(Complaint)).all()
        return {
            "total_rooms": len(db_session.scalars(select(HostelRoom)).all()),
            "total_beds": len(beds),
            "occupied_beds": occupied,
            "unavailable_beds": unavailable,
            "available_beds": len(beds) - occupied - unavailable,
            "pending_applications": sum(1 for a in apps if a.status == "pending"),
            "approved_unallocated_applications": sum(
                1 for a in apps if a.status == "approved" and a.id not in active_apps
            ),
            "open_complaints": sum(1 for c in complaints if c.status == "open"),
            "in_progress_complaints": sum(1 for c in complaints if c.status == "in_progress"),
        }

    def check():
        got = dash()
        expected = db_counts()
        for key, value in expected.items():
            assert got[key] == value, (key, got, expected)
        return got

    # Per-example fixtures: one room, one bed, two pending applications, two open complaints.
    room = client.post(
        ROOMS_URL,
        json={"building": "Block-P36", "room_number": f"R{uuid.uuid4().hex[:10]}", "capacity": 2},
        headers=headers,
    )
    assert room.status_code == 201, room.text
    room_id = room.json()["id"]
    bed = client.post(f"{ROOMS_URL}/{room_id}/beds", json={"bed_label": "b0"}, headers=headers)
    assert bed.status_code == 201, bed.text
    bed_ids = [bed.json()["id"]]
    pending_apps, reviewed_apps, complaint_ids = [], [], []
    for _ in range(2):
        student = make_extra_student(db_session)
        application = HostelApplication(student_id=student.id, status="pending")
        db_session.add(application)
        db_session.flush()
        pending_apps.append(application.id)
        complaint = Complaint(student_id=student.id, status="open", description="p36")
        db_session.add(complaint)
        db_session.flush()
        complaint_ids.append(complaint.id)
    db_session.commit()
    check()

    open_ids = list(complaint_ids)
    progress_ids = []
    for op, pick in ops:
        before = dash()
        expect_ok = True
        if op == "create_room":
            resp = client.post(
                ROOMS_URL,
                json={
                    "building": "Block-P36",
                    "room_number": f"R{uuid.uuid4().hex[:10]}",
                    "capacity": 1 + pick % 3,
                },
                headers=headers,
            )
            assert resp.status_code == 201, resp.text
        elif op == "create_bed":
            resp = client.post(
                f"{ROOMS_URL}/{room_id}/beds",
                json={"bed_label": f"n{len(bed_ids)}"},
                headers=headers,
            )
            if resp.status_code == 201:
                bed_ids.append(resp.json()["id"])
            else:
                assert resp.status_code in (409, 422), resp.text
                expect_ok = False
        elif op == "bed_overflow":
            resp = client.post(
                f"{ROOMS_URL}/{room_id}/beds",
                json={"bed_label": "b0"},  # duplicate label within the room
                headers=headers,
            )
            assert not resp.is_success, resp.text
            expect_ok = False
        elif op == "toggle_unavailable":
            bed_id = bed_ids[pick % len(bed_ids)]
            resp = client.patch(
                f"/api/v1/hostel/beds/{bed_id}",
                json={"is_unavailable": pick % 2 == 0},
                headers=headers,
            )
            assert resp.status_code == 200, resp.text
        elif op == "toggle_missing_bed":
            resp = client.patch(
                "/api/v1/hostel/beds/2000000000", json={"is_unavailable": True}, headers=headers
            )
            assert resp.status_code == 404, resp.text
            expect_ok = False
        elif op in ("approve", "reject"):
            if not pending_apps:
                continue
            app_id = pending_apps.pop()
            body = {"status": "approved"} if op == "approve" else {
                "status": "rejected", "rejection_reason": "p36 reason"
            }
            resp = client.patch(
                f"/api/v1/hostel/applications/{app_id}", json=body, headers=headers
            )
            assert resp.status_code == 200, resp.text
            reviewed_apps.append(app_id)
        elif op == "reject_no_reason":
            if not pending_apps:
                continue
            resp = client.patch(
                f"/api/v1/hostel/applications/{pending_apps[-1]}",
                json={"status": "rejected"},
                headers=headers,
            )
            assert resp.status_code == 422, resp.text
            expect_ok = False
        elif op == "review_again":
            if not reviewed_apps:
                continue
            resp = client.patch(
                f"/api/v1/hostel/applications/{reviewed_apps[0]}",
                json={"status": "approved"},
                headers=headers,
            )
            assert resp.status_code == 409, resp.text
            expect_ok = False
        elif op == "complaint_progress":
            if not open_ids:
                continue
            cid = open_ids.pop()
            resp = client.patch(
                f"/api/v1/hostel/complaints/{cid}", json={"status": "in_progress"}, headers=headers
            )
            assert resp.status_code == 200, resp.text
            progress_ids.append(cid)
        elif op == "complaint_resolve":
            pool = progress_ids or open_ids
            if not pool:
                continue
            cid = pool.pop()
            resp = client.patch(
                f"/api/v1/hostel/complaints/{cid}", json={"status": "resolved"}, headers=headers
            )
            assert resp.status_code == 200, resp.text
        else:  # complaint_bad: invalid transition back to "open"
            target = (progress_ids or open_ids or complaint_ids)[0]
            resp = client.patch(
                f"/api/v1/hostel/complaints/{target}", json={"status": "open"}, headers=headers
            )
            assert not resp.is_success, resp.text
            expect_ok = False

        after = check()
        if not expect_ok:
            assert after == before


# --- Task 8.1: permissions, field exposure and 422 hygiene --------------------------
HOSTEL_BASE = "/api/v1/hostel"

# (method, path, JSON body). Path ids are arbitrary: the role guard runs before any lookup.
_P1_ENDPOINTS = [
    ("GET", "/rooms", None),
    ("POST", "/rooms", {"building": "Blk", "room_number": "ZZ1", "capacity": 2}),
    ("GET", "/rooms/1", None),
    ("PATCH", "/rooms/1", {"capacity": 3}),
    ("POST", "/rooms/1/beds", {"bed_label": "A1"}),
    ("PATCH", "/beds/1", {"is_unavailable": True}),
    ("GET", "/applications/1", None),
    ("POST", "/allocations", {"application_id": 1, "bed_id": 1}),
    ("GET", "/allocations", None),
    ("PATCH", "/allocations/1", {"active": False}),
    ("GET", "/complaints", None),
    ("PATCH", "/complaints/1", {"status": "in_progress"}),
    ("POST", "/announcements", {"title": "T", "body": "B"}),
    ("GET", "/announcements", None),
]


def _db_snapshot(db):
    from app.models.complaint import Complaint
    from app.models.hostel_allocation import HostelAllocation
    from app.models.hostel_application import HostelApplication
    from app.models.hostel_bed import HostelBed
    from app.models.hostel_room import HostelRoom
    from app.models.announcement import Announcement

    db.expire_all()
    snap = {}
    for model in (
        HostelRoom, HostelBed, HostelApplication, HostelAllocation, Complaint, Announcement
    ):
        rows = db.query(model).all()
        snap[model.__name__] = sorted(
            tuple(sorted((c.name, repr(getattr(r, c.name))) for c in model.__table__.columns))
            for r in rows
        )
    return snap


def _make_system_admin(db):
    from app.core.security import hash_password
    from app.models.user import User
    from conftest import TEST_PASSWORD

    user = User(
        email=f"sysadmin.{uuid.uuid4().hex[:8]}@example.test",
        password_hash=hash_password(TEST_PASSWORD),
        role="system_admin",
        full_name="Fictional SysAdmin",
    )
    db.add(user)
    db.flush()
    return user


@settings(**HOSTEL_SETTINGS)
@given(
    endpoint=st.sampled_from(_P1_ENDPOINTS),
    caller=st.sampled_from(["none", "student", "faculty", "system_admin"]),
)
def test_property_1_hostel_only_access_on_every_new_endpoint(
    client, users, auth_headers, db_session, endpoint, caller
):
    # Feature: hostel-portal, Property 1: Hostel-only access on every new endpoint
    # **Validates: Requirements 1.1, 1.2, 1.3**
    method, path, body = endpoint
    if caller == "none":
        headers = {}
    elif caller == "system_admin":
        sysadmin = _make_system_admin(db_session)
        headers = auth_headers(sysadmin.email)
    else:
        key = "student_a" if caller == "student" else "faculty"
        headers = auth_headers(users[key].email)

    before = _db_snapshot(db_session)
    resp = client.request(method, HOSTEL_BASE + path, json=body, headers=headers)
    expected = 401 if caller == "none" else 403
    assert resp.status_code == expected, (method, path, caller, resp.text)
    assert "password_hash" not in resp.text
    assert "Traceback" not in resp.text
    assert _db_snapshot(db_session) == before


_P2_FIELDS = {
    "bed": {
        "id", "bed_label", "is_unavailable", "status",
        "resident_full_name", "resident_roll_number",
    },
    "room": {
        "id", "building", "room_number", "capacity", "occupancy", "available_beds_count",
        "occupied_beds_count", "unavailable_beds_count", "beds",
    },
    "detail": {
        "id", "student_full_name", "student_roll_number", "student_program", "status",
        "rejection_reason", "submitted_at", "preferred_room_type", "special_requirements",
        "allocation",
    },
    "alloc_summary": {"room_building", "room_number", "bed_label"},
    "allocation": {
        "id", "application_id", "bed_id", "room_building", "room_number", "bed_label",
        "student_full_name", "student_roll_number", "active", "allocated_at",
    },
    "complaint": {
        "id", "status", "description", "created_at", "student_full_name",
        "student_roll_number", "room_number", "bed_label", "assigned_to", "resolved_at",
        "resolution_note",
    },
    "assignee": {"id", "full_name"},
    "announcement": {"id", "title", "body", "created_at"},
}


def _assert_exact(obj, kind):
    assert set(obj) == _P2_FIELDS[kind], (kind, set(obj) ^ _P2_FIELDS[kind])
    if kind == "room":
        for bed in obj["beds"]:
            _assert_exact(bed, "bed")
    elif kind == "detail" and obj["allocation"] is not None:
        _assert_exact(obj["allocation"], "alloc_summary")
    elif kind == "complaint" and obj["assigned_to"] is not None:
        _assert_exact(obj["assigned_to"], "assignee")


@settings(**HOSTEL_SETTINGS)
@given(
    n_beds=st.integers(min_value=1, max_value=3),
    allocate=st.booleans(),
    assign=st.booleans(),
    title=st.text(alphabet="abcdefghij ", min_size=1, max_size=30).filter(lambda s: s.strip()),
)
def test_property_2_responses_expose_only_listed_fields(
    client, users, auth_headers, db_session, n_beds, allocate, assign, title
):
    # Feature: hostel-portal, Property 2: Responses never expose unlisted fields
    # **Validates: Requirements 1.4**
    from app.models.complaint import Complaint
    from app.models.hostel_application import HostelApplication
    from conftest import make_extra_student

    headers = auth_headers(users["hostel_admin"].email)
    room = client.post(
        ROOMS_URL,
        json={"building": "Block-P2", "room_number": f"R{uuid.uuid4().hex[:10]}", "capacity": n_beds},
        headers=headers,
    )
    assert room.status_code == 201, room.text
    _assert_exact(room.json(), "room")
    room_id = room.json()["id"]

    bed_ids = []
    for i in range(n_beds):
        bed = client.post(f"{ROOMS_URL}/{room_id}/beds", json={"bed_label": f"b{i}"}, headers=headers)
        assert bed.status_code == 201, bed.text
        _assert_exact(bed.json(), "bed")
        bed_ids.append(bed.json()["id"])
    patched = client.patch(f"{HOSTEL_BASE}/beds/{bed_ids[0]}", json={"bed_label": "bz"}, headers=headers)
    assert patched.status_code == 200, patched.text
    _assert_exact(patched.json(), "bed")
    patched_room = client.patch(f"{ROOMS_URL}/{room_id}", json={"building": "Block-P2b"}, headers=headers)
    assert patched_room.status_code == 200, patched_room.text
    _assert_exact(patched_room.json(), "room")

    student = make_extra_student(db_session)
    application = HostelApplication(student_id=student.id, status="approved")
    db_session.add(application)
    db_session.flush()
    complaint = Complaint(student_id=student.id, status="open", description="Fictional leak")
    db_session.add(complaint)
    db_session.flush()

    if allocate:
        alloc = client.post(
            f"{HOSTEL_BASE}/allocations",
            json={"application_id": application.id, "bed_id": bed_ids[-1]},
            headers=headers,
        )
        assert alloc.status_code == 201, alloc.text
        _assert_exact(alloc.json(), "allocation")
    if assign:
        resp = client.patch(
            f"{HOSTEL_BASE}/complaints/{complaint.id}",
            json={"assigned_to_user_id": users["hostel_admin"].id, "status": "in_progress"},
            headers=headers,
        )
        assert resp.status_code == 200, resp.text
        _assert_exact(resp.json(), "complaint")
    ann = client.post(
        f"{HOSTEL_BASE}/announcements", json={"title": title, "body": "Fictional body"}, headers=headers
    )
    assert ann.status_code == 201, ann.text
    _assert_exact(ann.json(), "announcement")

    texts = []
    for path, kind, is_list in (
        ("/rooms", "room", True),
        (f"/rooms/{room_id}", "room", False),
        (f"/applications/{application.id}", "detail", False),
        ("/allocations", "allocation", True),
        ("/complaints", "complaint", True),
        ("/announcements", "announcement", True),
    ):
        resp = client.get(HOSTEL_BASE + path, headers=headers)
        assert resp.status_code == 200, (path, resp.text)
        texts.append(resp.text)
        data = resp.json()
        for item in data if is_list else [data]:
            _assert_exact(item, kind)
    review = client.patch(
        f"{HOSTEL_BASE}/applications/{application.id}",
        json={"status": "approved"},
        headers=headers,
    )
    texts.append(review.text)
    for text in texts:
        assert "password_hash" not in text
        assert "password" not in text.lower()


_P_422_REQUESTS = [
    ("POST", "/rooms", {"building": "B", "room_number": "1", "capacity": 0}),
    ("POST", "/rooms", {"building": "B"}),
    ("POST", "/rooms", {"building": "B", "room_number": "1", "capacity": 2, "extra": 1}),
    ("PATCH", "/rooms/1", {"capacity": 99}),
    ("PATCH", "/rooms/1", {"unknown": "x"}),
    ("POST", "/rooms/1/beds", {"bed_label": ""}),
    ("POST", "/rooms/1/beds", {}),
    ("PATCH", "/beds/1", {"is_unavailable": "maybe"}),
    ("PATCH", "/beds/1", {"role": "student"}),
    ("POST", "/allocations", {"application_id": "abc"}),
    ("PATCH", "/allocations/1", {"active": True}),
    ("PATCH", "/complaints/1", {"status": "open"}),
    ("PATCH", "/complaints/1", {"resolution_note": "x" * 501}),
    ("POST", "/announcements", {"title": "", "body": "b"}),
    ("POST", "/announcements", {"title": "t"}),
    ("PATCH", "/applications/1", {"status": "pending"}),
    ("GET", "/rooms?bed_status=bogus", None),
    ("GET", "/complaints?status=bogus", None),
    ("GET", "/allocations?active=maybe", None),
    ("GET", "/applications/abc", None),
    ("GET", "/rooms/abc", None),
]


@settings(**HOSTEL_SETTINGS)
@given(request=st.sampled_from(_P_422_REQUESTS))
def test_property_1_validation_errors_carry_no_stack_trace(
    client, users, auth_headers, request
):
    # Feature: hostel-portal, Property 1: Hostel-only access (422 hygiene)
    # **Validates: Requirements 1.5, 14.6, 14.11**
    method, path, body = request
    headers = auth_headers(users["hostel_admin"].email)
    resp = client.request(method, HOSTEL_BASE + path, json=body, headers=headers)
    assert resp.status_code == 422, (method, path, resp.text)
    payload = resp.json()
    assert set(payload) == {"detail"}
    assert isinstance(payload["detail"], list) and payload["detail"]
    for err in payload["detail"]:
        assert set(err) <= {"loc", "msg", "type"}
    for marker in ("Traceback", 'File "', "password_hash", ".py"):
        assert marker not in resp.text
