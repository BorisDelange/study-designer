from tests.conftest import PASSWORD, bearer


def test_the_first_run_makes_the_admin_once(client):
    assert client.get("/api/v1/setup/status").json()["initialized"] is False
    r = client.post("/api/v1/setup/initialize", json={"username": "admin", "password": PASSWORD})
    assert r.status_code == 200
    assert r.json()["user"]["role"] == "admin"
    assert client.get("/api/v1/setup/status").json()["initialized"] is True
    again = client.post("/api/v1/setup/initialize", json={"username": "other", "password": PASSWORD})
    assert again.status_code == 409


def test_the_setup_token_guards_a_new_instance(tmp_path):
    from fastapi.testclient import TestClient

    from app.config import Settings
    from app.main import create_app

    with TestClient(create_app(Settings(data_dir=tmp_path, _env_file=None, setup_token="t0ken"))) as c:
        assert c.get("/api/v1/setup/status").json()["setupTokenRequired"] is True
        assert c.post("/api/v1/setup/initialize", json={"username": "a", "password": PASSWORD}).status_code == 403
        assert c.post("/api/v1/setup/initialize", json={"username": "a", "password": PASSWORD, "setup_token": "t0ken"}).status_code == 200


def test_the_wizard_shows_the_database_to_anyone_before_the_first_account_then_to_the_admin(client, settings):
    info = client.get("/api/v1/setup/db-info").json()
    assert info["engine"] == "sqlite"
    assert info["location"].endswith("study-designer.db")
    assert info["dataDir"] == str(settings.data_dir.resolve())
    admin = bearer(client.post("/api/v1/setup/initialize", json={"username": "admin", "password": PASSWORD}).json())
    client.post("/api/v1/users", headers=admin, json={"username": "eve", "password": PASSWORD, "role": "editor"})
    editor = bearer(client.post("/api/v1/auth/login", json={"username": "eve", "password": PASSWORD}).json())
    assert client.get("/api/v1/setup/db-info").status_code == 401
    assert client.get("/api/v1/setup/db-info", headers=editor).status_code == 403
    assert client.get("/api/v1/setup/db-info", headers=admin).json()["engine"] == "sqlite"


def test_the_database_is_described_without_its_password(tmp_path):
    from app.config import Settings
    from app.routes.setup import describe_database

    info = describe_database(Settings(data_dir=tmp_path, _env_file=None, database_url="postgresql+psycopg://sd:s3cret@db.chu.local:5433/sd"))
    assert info["engine"] == "postgresql"
    assert info["location"] == "db.chu.local:5433/sd"
    assert "s3cret" not in str(info)


def test_a_new_password_differs_from_the_current_one(client, admin):
    r = client.post("/api/v1/auth/me/password", headers=admin, json={"current_password": PASSWORD, "new_password": PASSWORD})
    assert r.status_code == 422
    assert r.json()["detail"]["code"] == "password_same_as_current"


def test_the_password_policy(client):
    for bad, code in [("short", "password_too_short"), ("motdepasse123", "password_common"), ("adminadminadmin", "password_is_username")]:
        r = client.post("/api/v1/setup/initialize", json={"username": "adminadminadmin", "password": bad})
        assert r.status_code == 422
        assert r.json()["detail"]["code"] == code


def test_login_refresh_and_me(client, admin):
    assert client.get("/api/v1/auth/me").status_code == 401
    assert client.post("/api/v1/auth/login", json={"username": "admin", "password": "wrong password!"}).status_code == 401
    assert client.post("/api/v1/auth/login", json={"username": "nobody", "password": PASSWORD}).status_code == 401
    s = client.post("/api/v1/auth/login", json={"username": "ADMIN", "password": PASSWORD}).json()
    me = client.get("/api/v1/auth/me", headers=bearer(s)).json()
    assert me["displayName"] == "Ada Admin"
    renewed = client.post("/api/v1/auth/refresh", json={"refresh_token": s["refresh_token"]})
    assert renewed.status_code == 200
    # An access token is no refresh token.
    assert client.post("/api/v1/auth/refresh", json={"refresh_token": s["access_token"]}).status_code == 401


def test_a_password_change_ends_the_other_sessions(client, admin):
    r = client.post("/api/v1/auth/me/password", headers=admin, json={"current_password": PASSWORD, "new_password": "another long password"})
    assert r.status_code == 200
    assert client.get("/api/v1/auth/me", headers=admin).status_code == 401
    assert client.get("/api/v1/auth/me", headers=bearer(r.json())).status_code == 200


def test_the_profile_is_the_accounts(client, admin):
    r = client.put("/api/v1/auth/me/profile", headers=admin, json={"firstName": " Ada ", "orcid": "0000", "unknown": "x"})
    assert r.json()["profile"] == {"firstName": "Ada", "lastName": "", "email": "", "affiliation": "", "profession": "", "orcid": "0000"}


def test_the_admin_manages_accounts_and_keeps_one_admin(client, admin, make_user):
    editor = make_user("eve")
    assert client.post("/api/v1/users", headers=editor, json={"username": "x", "password": PASSWORD}).status_code == 403
    me = client.get("/api/v1/auth/me", headers=admin).json()
    assert client.patch(f"/api/v1/users/{me['id']}", headers=admin, json={"role": "editor"}).json()["detail"]["code"] == "last_admin"
    assert client.patch(f"/api/v1/users/{me['id']}", headers=admin, json={"active": False}).json()["detail"]["code"] == "last_admin"
    # Deactivated, its sessions end.
    assert client.patch(f"/api/v1/users/{editor.id}", headers=admin, json={"active": False}).status_code == 200
    assert client.get("/api/v1/auth/me", headers=editor).status_code == 401
    assert client.post("/api/v1/auth/login", json={"username": "eve", "password": PASSWORD}).status_code == 401
    assert client.post("/api/v1/users", headers=admin, json={"username": "EVE", "password": PASSWORD}).status_code == 409


def test_the_instance_starts_with_five_system_roles(client, admin):
    roles = client.get("/api/v1/roles", headers=admin).json()
    assert [r["id"] for r in roles["roles"]] == ["admin", "editor", "investigator", "reviewer", "viewer"]
    assert all(r["system"] for r in roles["roles"])
    assert "user:manage" in roles["permissions"]
    by_id = {r["id"]: r for r in roles["roles"]}
    # The admin holds every permission and cannot be changed.
    assert by_id["admin"]["permissions"] == list(roles["permissions"]) and not by_id["admin"]["editable"]
    assert by_id["admin"]["users"] == 1
    assert by_id["investigator"]["label"] == {"fr": "Investigateur", "en": "Investigator"}
    assert client.patch("/api/v1/roles/admin", headers=admin, json={"permissions": []}).json()["detail"]["code"] == "admin_role"
    assert client.patch("/api/v1/roles/admin", headers=admin, json={"label": {"fr": "Chef", "en": "Boss"}}).json()["detail"]["code"] == "admin_role"
    assert client.delete("/api/v1/roles/admin", headers=admin).status_code == 409


def test_the_admin_makes_a_role_gives_it_to_an_account_and_removes_it_once_unused(client, admin, make_user):
    r = client.post("/api/v1/roles", headers=admin, json={"label": {"fr": "Data scientiste", "en": "Data scientist"}, "permissions": ["stats:read", "protocol:read-any"]})
    assert r.status_code == 201, r.text
    role = r.json()
    assert role["id"] == "data-scientist" and not role["system"]
    # Kept in the catalogue's order, whatever order they were sent in.
    assert role["permissions"] == ["protocol:read-any", "stats:read"]
    assert client.post("/api/v1/roles", headers=admin, json={"label": {"fr": "", "en": "Data scientist"}}).json()["id"] == "data-scientist-2"
    assert client.post("/api/v1/roles", headers=admin, json={"label": {"fr": "x"}, "permissions": ["root:all"]}).json()["detail"]["code"] == "unknown_permission"
    assert client.post("/api/v1/roles", headers=admin, json={"label": {"fr": " "}}).json()["detail"]["code"] == "label_required"

    dana = make_user("dana", "data-scientist")
    me = client.get("/api/v1/auth/me", headers=dana).json()
    assert me["role"] == "data-scientist" and me["permissions"] == ["protocol:read-any", "stats:read"]
    assert client.get("/api/v1/protocols/facets", headers=dana).status_code == 200

    # Its permissions changed: the account's follow at once.
    assert client.patch("/api/v1/roles/data-scientist", headers=admin, json={"permissions": ["protocol:read-any"]}).status_code == 200
    assert client.get("/api/v1/protocols/facets", headers=dana).status_code == 403
    renamed = client.patch("/api/v1/roles/data-scientist", headers=admin, json={"label": {"fr": "Analyste", "en": "Analyst"}, "description": {"fr": "Lit tout.", "en": "Reads everything."}}).json()
    assert renamed["label"]["en"] == "Analyst" and renamed["description"]["fr"] == "Lit tout." and renamed["users"] == 1

    assert client.delete("/api/v1/roles/data-scientist", headers=admin).json()["detail"] == {"code": "role_in_use", "message": "Accounts hold this role: give them another first.", "count": 1}
    assert client.patch(f"/api/v1/users/{dana.id}", headers=admin, json={"role": "viewer"}).status_code == 200
    assert client.delete("/api/v1/roles/data-scientist", headers=admin).status_code == 204
    assert client.delete("/api/v1/roles/viewer", headers=admin).json()["detail"]["code"] == "system_role"
    assert client.post("/api/v1/users", headers=admin, json={"username": "zed", "password": PASSWORD, "role": "data-scientist"}).json()["detail"]["code"] == "unknown_role"


def test_only_user_manage_edits_the_roles(client, make_user):
    eve = make_user("eve", "editor")
    assert client.get("/api/v1/roles", headers=eve).status_code == 200
    assert client.post("/api/v1/roles", headers=eve, json={"label": {"en": "Mine"}}).status_code == 403
    assert client.patch("/api/v1/roles/editor", headers=eve, json={"permissions": ["user:manage"]}).status_code == 403


def test_api_keys_sign_in_and_are_shown_once(client, admin):
    made = client.post("/api/v1/auth/me/api-keys", headers=admin, json={"name": "script"}).json()
    assert made["key"].startswith("sdk_")
    assert "key" not in client.get("/api/v1/auth/me/api-keys", headers=admin).json()[0]
    assert client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {made['key']}"}).status_code == 200
    client.delete(f"/api/v1/auth/me/api-keys/{made['id']}", headers=admin)
    assert client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {made['key']}"}).status_code == 401


def test_the_activity_log(client, admin, make_user):
    make_user("bob", "viewer")
    actions = [a["action"] for a in client.get("/api/v1/activity", headers=admin).json()]
    assert "instance.initialize" in actions and "user.create" in actions and "auth.login" in actions


def test_the_trusted_header_signs_in_only_through_the_proxy(tmp_path):
    from fastapi.testclient import TestClient

    from app.config import Settings
    from app.main import create_app

    secret = "s" * 40
    settings = Settings(data_dir=tmp_path, _env_file=None, trusted_header="X-Remote-User", trusted_proxies="testclient,127.0.0.1/32", trusted_proxy_secret=secret)
    with TestClient(create_app(settings), client=("127.0.0.1", 5000)) as c:
        c.post("/api/v1/setup/initialize", json={"username": "admin", "password": PASSWORD})
        assert c.post("/api/v1/auth/trusted", headers={"X-Remote-User": "admin"}).status_code == 401
        r = c.post("/api/v1/auth/trusted", headers={"X-Remote-User": "admin", "X-SD-Proxy-Secret": secret})
        assert r.status_code == 200
        assert c.post("/api/v1/auth/trusted", headers={"X-Remote-User": "ghost", "X-SD-Proxy-Secret": secret}).json()["detail"]["code"] == "no_account"
