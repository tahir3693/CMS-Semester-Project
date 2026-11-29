"""Feature: db-auth, Property 10: Role guard rejects mismatched roles.

**Validates: Requirements 5.3**
"""
from hypothesis import HealthCheck, given, settings, strategies as st

ENDPOINT_ROLE = {
    "/api/v1/students/me": "student",
    "/api/v1/faculty/me": "faculty",
    "/api/v1/hostel/me": "hostel_admin",
}


@settings(max_examples=30, deadline=None, suppress_health_check=list(HealthCheck))
@given(
    key=st.sampled_from(["student_a", "student_b", "faculty", "hostel_admin"]),
    path=st.sampled_from(sorted(ENDPOINT_ROLE)),
)
def test_only_matching_role_passes_guard(client, users, auth_headers, key, path):
    user = users[key]
    resp = client.get(path, headers=auth_headers(user.email))
    if user.role == ENDPOINT_ROLE[path]:
        assert resp.status_code == 200
    else:
        assert resp.status_code == 403
