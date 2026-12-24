"""Unhandled exceptions return a generic 500 without leaking details.

Validates: Requirements 3.5
"""

import pytest
from fastapi.testclient import TestClient

from app.main import app

TEST_ROUTE_PATH = "/__test__/boom"


@pytest.fixture()
def boom_route():
    def boom():
        raise RuntimeError("secret internal detail password_hash=abc")

    app.add_api_route(TEST_ROUTE_PATH, boom, methods=["GET"])
    added = app.router.routes[-1]
    try:
        yield TEST_ROUTE_PATH
    finally:
        app.router.routes.remove(added)


def test_unhandled_exception_returns_generic_500(boom_route):
    client = TestClient(app, raise_server_exceptions=False)
    response = client.get(boom_route)

    assert response.status_code == 500
    assert response.json() == {"detail": "Internal server error"}
    assert "secret" not in response.text
    assert "Traceback" not in response.text


def test_test_route_is_removed_after_use():
    assert all(getattr(r, "path", None) != TEST_ROUTE_PATH for r in app.routes)
