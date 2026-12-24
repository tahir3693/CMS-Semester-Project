"""Route guard inventory tests (final-polish)."""

from hypothesis import given, settings, strategies as st

from app.main import app

try:
    from tests.route_inventory import PUBLIC_ALLOWLIST, iter_routes
except ModuleNotFoundError:  # tests/ is not a package under rootdir import mode
    from route_inventory import PUBLIC_ALLOWLIST, iter_routes

VALID_ROLES = {"student", "faculty", "hostel_admin", "system_admin"}

ROUTES = iter_routes(app)


def test_inventory_is_not_empty():
    assert ROUTES, "route inventory found no routes"


def test_public_allowlist_routes_exist():
    present = {(r.method, r.path) for r in ROUTES}
    assert PUBLIC_ALLOWLIST <= present


# Feature: final-polish, Property 1
# **Validates: Requirements 1.1, 1.4, 2.6**
@settings(max_examples=100, deadline=None)
@given(route=st.sampled_from(ROUTES))
def test_every_route_is_guarded_or_explicitly_public(route):
    """Property 1: Every route is guarded or explicitly public."""
    if route.is_public:
        return
    assert route.allowed_roles is not None, (
        f"Unguarded route: {route.method} {route.path} has no require_role "
        "guard and is not in PUBLIC_ALLOWLIST"
    )
    assert route.allowed_roles, (
        f"{route.method} {route.path} has an empty effective role set"
    )
    assert route.allowed_roles <= VALID_ROLES


FORBIDDEN_IDENTITY_PARAMS = {"user_id", "student_id", "faculty_id"}
IDENTITY_PREFIXES = ("/api/v1/students/me", "/api/v1/faculty/me")
IDENTITY_ROUTES = [r for r in ROUTES if r.path.startswith(IDENTITY_PREFIXES)]


def test_identity_routes_found():
    assert IDENTITY_ROUTES, "no /students/me or /faculty/me routes found"


# Feature: final-polish, Property 4
# **Validates: Requirements 2.1, 2.2, 2.3**
@settings(max_examples=100, deadline=None)
@given(route=st.sampled_from(IDENTITY_ROUTES))
def test_identity_comes_only_from_jwt(route):
    """Property 4: no path/query/body param is named user_id, student_id or faculty_id."""
    leaked = route.param_names & FORBIDDEN_IDENTITY_PARAMS
    assert not leaked, (
        f"{route.method} {route.path} accepts client-supplied identity: {sorted(leaked)}"
    )


def test_no_unguarded_routes_listed():
    """Exhaustive companion: lists every offending route in one message."""
    offenders = [
        f"{r.method} {r.path}"
        for r in ROUTES
        if not r.is_public and not r.allowed_roles
    ]
    assert not offenders, f"Unguarded routes: {offenders}"
