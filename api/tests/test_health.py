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
