"""Each test gets a server of its own, on a data folder of its own (SQLite in it)."""

from __future__ import annotations

import pytest
from fastapi.testclient import TestClient

from app.config import Settings
from app.main import create_app


@pytest.fixture
def settings(tmp_path):
    return Settings(data_dir=tmp_path / "data", _env_file=None)


@pytest.fixture
def app(settings):
    return create_app(settings)


@pytest.fixture
def client(app):
    with TestClient(app) as c:
        yield c


PASSWORD = "a long enough password"


def bearer(session: dict) -> dict:
    return {"Authorization": f"Bearer {session['access_token']}"}


@pytest.fixture
def admin(client):
    """The instance's admin, made by the first-run wizard: its session's headers."""
    r = client.post("/api/v1/setup/initialize", json={"username": "admin", "password": PASSWORD, "profile": {"firstName": "Ada", "lastName": "Admin"}})
    assert r.status_code == 200, r.text
    return bearer(r.json())


@pytest.fixture
def make_user(client, admin):
    """An account of that role, signed in: its session's headers (and its id, as `.id`)."""

    class Headers(dict):
        id: int

    def make(username: str, role: str = "editor") -> Headers:
        r = client.post("/api/v1/users", headers=admin, json={"username": username, "password": PASSWORD, "role": role, "profile": {"firstName": username.title()}})
        assert r.status_code == 201, r.text
        s = client.post("/api/v1/auth/login", json={"username": username, "password": PASSWORD}).json()
        h = Headers(bearer(s))
        h.id = s["user"]["id"]
        return h

    return make
