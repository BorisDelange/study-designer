import pytest

from app.config import EXAMPLE_SECRET, Settings
from app.main import create_app


def test_health_answers_with_the_versions(client):
    r = client.get("/api/v1/health")
    assert r.status_code == 200
    assert r.json()["status"] == "ok"
    assert r.headers["cache-control"] == "no-store"


def test_the_data_folder_holds_the_database_and_a_private_secret(settings, app):
    assert (settings.data_dir / "study-designer.db").exists()
    key = settings.signing_key
    assert len(key) >= 32
    assert (settings.data_dir / "secret.key").stat().st_mode & 0o777 == 0o600
    # Read again, the same.
    assert Settings(data_dir=settings.data_dir, _env_file=None).signing_key == key


@pytest.mark.parametrize("bad", [{"secret_key": EXAMPLE_SECRET}, {"secret_key": "short"}, {"cors_origins": "*"}])
def test_refuses_to_start_with_unsafe_settings(tmp_path, bad):
    with pytest.raises(SystemExit):
        create_app(Settings(data_dir=tmp_path, _env_file=None, **bad))


def test_a_body_past_its_bound_is_refused_before_it_is_read(tmp_path):
    app = create_app(Settings(data_dir=tmp_path, _env_file=None, max_body_mb=1))
    from fastapi.testclient import TestClient

    with TestClient(app) as c:
        r = c.post("/api/v1/health", content=b"x" * (2 * 1024 * 1024))
        assert r.status_code == 413
        assert r.json()["detail"]["code"] == "body_too_large"


def _site(tmp_path):
    site = tmp_path / "site"
    (site / "people").mkdir(parents=True)
    (site / "index.html").write_text("home")
    (site / "people" / "index.html").write_text("people")
    (site / "404.html").write_text("missing")
    return site


def test_serves_the_built_site_beside_the_api(tmp_path):
    from fastapi.testclient import TestClient

    app = create_app(Settings(data_dir=tmp_path / "data", static_dir=str(_site(tmp_path)), _env_file=None))
    with TestClient(app) as c:
        assert c.get("/").text == "home"
        assert c.get("/people").text == "people"
        r = c.get("/protocols/abc/context")
        assert (r.status_code, r.text) == (404, "missing")
        assert c.get("/../secret.key").status_code == 404
        assert c.get("/api/v1/health").json()["status"] == "ok"


def test_under_a_base_path_the_site_and_the_api_sit_below_it(tmp_path):
    from fastapi.testclient import TestClient

    app = create_app(Settings(data_dir=tmp_path / "data", static_dir=str(_site(tmp_path)), base_path="/docker-42/", _env_file=None))
    with TestClient(app) as c:
        assert c.get("/docker-42/people/").text == "people"
        assert c.get("/docker-42/api/v1/health").json()["status"] == "ok"
        r = c.get("/docker-42", follow_redirects=False)
        assert (r.status_code, r.headers["location"]) == (308, "/docker-42/")
        assert c.get("/people").status_code == 404
        assert c.get("/api/v1/health").status_code == 404
