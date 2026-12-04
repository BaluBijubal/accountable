"""Signed out, every route but /api/health and /api/config refuses with 401 (SI1, criterion 2).

The routes are found by walking the app's own description of its API, so a new route can't be
left open by mistake.
"""

import re

import pytest
from accountable.app import create_app
from fastapi.testclient import TestClient

OPEN = {"/api/health", "/api/config"}


def api_routes() -> list[tuple[str, str]]:
    found = []
    for template, operations in create_app().openapi()["paths"].items():
        path = re.sub(r"\{[^}]+\}", "1", template)
        found.extend((method.upper(), path) for method in sorted(operations))
    return found


ROUTES = api_routes()


def test_the_walk_finds_the_routes():
    assert ("GET", "/api/deals/1") in ROUTES and ("POST", "/api/deals/1/move") in ROUTES
    assert len(ROUTES) > 30


@pytest.mark.parametrize("method, path", [r for r in ROUTES if r[1] not in OPEN])
def test_signed_out_every_route_refuses(engine, db_file, method, path):
    with TestClient(create_app(db_file), base_url="http://127.0.0.1") as client:
        reply = client.request(method, path, json={})
    assert reply.status_code == 401, f"{method} {path}"
    assert reply.json() == {"detail": "Sign in to continue"}


@pytest.mark.parametrize("path", sorted(OPEN))
def test_health_and_config_need_no_token(engine, db_file, path):
    with TestClient(create_app(db_file), base_url="http://127.0.0.1") as client:
        assert client.get(path).status_code == 200
