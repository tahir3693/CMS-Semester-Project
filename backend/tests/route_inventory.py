"""Route inventory used by the security audit tests.

Walks ``app.routes`` and reports, per (method, path), which role guards sit in
the dependency tree. Run ``python -m tests.route_inventory --markdown`` from
``backend`` to print the audit table for ``docs/security-audit.md``.
"""

from __future__ import annotations

import sys
from collections.abc import Callable
from dataclasses import dataclass
from pathlib import Path

from fastapi.routing import APIRoute

if __package__ in (None, ""):  # allow running as a plain script too
    sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.core.deps import get_assigned_course  # noqa: E402

PUBLIC_ALLOWLIST: frozenset[tuple[str, str]] = frozenset(
    {("GET", "/health"), ("POST", "/api/v1/auth/login")}
)

SKIPPED_PATHS: frozenset[str] = frozenset(
    {"/docs", "/redoc", "/openapi.json", "/docs/oauth2-redirect"}
)

_IGNORED_METHODS = {"HEAD", "OPTIONS"}


@dataclass(frozen=True)
class RouteInfo:
    method: str
    path: str
    allowed_roles: frozenset[str] | None  # None = no role guard found
    param_names: frozenset[str]  # path, query and body field names
    course_scoped: bool = False
    guard_names: tuple[str, ...] = ()

    @property
    def is_public(self) -> bool:
        return (self.method, self.path) in PUBLIC_ALLOWLIST


def _walk(dependant):
    """Yield ``dependant`` and every nested sub-dependant."""
    yield dependant
    for sub in dependant.dependencies:
        yield from _walk(sub)


def find_role_guards(dependant) -> list[Callable]:
    """Return every callable tagged ``is_role_guard`` in the dependency tree."""
    return [
        d.call
        for d in _walk(dependant)
        if d.call is not None and getattr(d.call, "is_role_guard", False)
    ]


def _is_course_scoped(dependant) -> bool:
    return any(d.call is get_assigned_course for d in _walk(dependant))


def _param_names(dependant) -> frozenset[str]:
    names: set[str] = set()
    for d in _walk(dependant):
        for group in (d.path_params, d.query_params, d.header_params, d.cookie_params):
            names.update(p.name for p in group)
        for p in d.body_params:
            names.add(p.name)
            model_fields = getattr(getattr(p, "field_info", None), "annotation", None)
            fields = getattr(model_fields, "model_fields", None)
            if fields:
                names.update(fields)
    return frozenset(names)


def _effective_roles(guards: list[Callable]) -> frozenset[str] | None:
    if not guards:
        return None
    roles: frozenset[str] | None = None
    for g in guards:
        allowed = frozenset(g.allowed_roles)
        roles = allowed if roles is None else roles & allowed
    return roles


def _flatten(routes):
    """Yield (path, methods, dependant) for every API route, including routes
    registered through ``include_router`` (FastAPI wraps those lazily)."""
    for route in routes:
        if isinstance(route, APIRoute):
            yield route.path, route.methods, route.dependant
        elif hasattr(route, "effective_route_contexts"):
            for ctx in route.effective_route_contexts():
                dependant = getattr(ctx, "dependant", None)
                if dependant is not None and getattr(ctx, "methods", None):
                    yield ctx.path, ctx.methods, dependant


def iter_routes(app) -> list[RouteInfo]:
    """One ``RouteInfo`` per (method, path) of every API route in ``app``."""
    result: list[RouteInfo] = []
    for path, methods, dependant in _flatten(app.routes):
        if path in SKIPPED_PATHS:
            continue
        guards = find_role_guards(dependant)
        roles = _effective_roles(guards)
        names = _param_names(dependant)
        scoped = _is_course_scoped(dependant)
        guard_names = tuple(sorted({"require_role" for _ in guards}))
        for method in sorted(set(methods) - _IGNORED_METHODS):
            result.append(
                RouteInfo(
                    method=method,
                    path=path,
                    allowed_roles=roles,
                    param_names=names,
                    course_scoped=scoped,
                    guard_names=guard_names,
                )
            )
    return result

def to_markdown(routes: list[RouteInfo]) -> str:
    lines = [
        "| Method | Path | Guard | Allowed roles | Course scoped |",
        "|---|---|---|---|---|",
    ]
    for r in sorted(routes, key=lambda x: (x.path, x.method)):
        if r.allowed_roles is not None:
            guard = "require_role"
            roles = ", ".join(sorted(r.allowed_roles)) or "(none)"
        elif r.is_public:
            guard, roles = "public (allowlisted)", "-"
        else:
            guard, roles = "NONE", "-"
        scoped = "yes" if r.course_scoped else "no"
        lines.append(f"| {r.method} | `{r.path}` | {guard} | {roles} | {scoped} |")
    return "\n".join(lines)


def main(argv: list[str] | None = None) -> int:
    argv = sys.argv[1:] if argv is None else argv
    from app.main import app

    routes = iter_routes(app)
    if "--markdown" in argv:
        print(to_markdown(routes))
    else:
        for r in routes:
            roles = sorted(r.allowed_roles) if r.allowed_roles is not None else None
            print(r.method, r.path, roles, "course_scoped" if r.course_scoped else "")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
