"""Git: an element linked to a repository and pushed there, against a bare repository on disk
(`SD_GIT_ALLOW_LOCAL_REMOTES`, for the tests only)."""

from __future__ import annotations

import io
import json
import os
import subprocess
import zipfile

import pytest
from fastapi.testclient import TestClient

from app.config import Settings
from app.crypto import open_sealed, seal
from app.git_remote import RemoteRefused, parse_remote, scrub, with_token
from app.main import create_app
from app.models import GitCredential

from .test_documents import doc, put

API = "/api/v1/git"


@pytest.fixture
def settings(tmp_path):
    return Settings(data_dir=tmp_path / "data", git_allow_local_remotes=True, _env_file=None)


def git(*args: str, cwd=None) -> str:
    env = {**os.environ, "GIT_CONFIG_GLOBAL": os.devnull, "GIT_CONFIG_NOSYSTEM": "1", "GIT_AUTHOR_NAME": "Out", "GIT_AUTHOR_EMAIL": "out@example.org", "GIT_COMMITTER_NAME": "Out", "GIT_COMMITTER_EMAIL": "out@example.org"}
    return subprocess.run(["git", *args], cwd=cwd, env=env, check=True, capture_output=True, text=True).stdout


@pytest.fixture
def bare(tmp_path):
    path = tmp_path / "remote.git"
    git("init", "-q", "--bare", "-b", "main", str(path))
    return path


def tree(files: dict[str, str | bytes]) -> bytes:
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w") as z:
        for name, content in files.items():
            z.writestr(name, content)
    return buf.getvalue()


def upload(files: dict[str, str | bytes]) -> dict:
    return {"tree": ("tree.zip", tree(files), "application/zip")}


def on_remote(bare, path: str) -> str:
    return git("--git-dir", str(bare), "show", f"main:{path}")


# ── Sealing and the remote's guard ──


def test_a_sealed_token_opens_only_for_what_it_belongs_to_and_with_an_old_key():
    new, old = os.urandom(32), os.urandom(32)
    sealed = seal([new], "glpat-secret", "git:1:gitlab.com")
    assert "glpat-secret" not in sealed
    assert open_sealed([new], sealed, "git:1:gitlab.com") == ("glpat-secret", False)
    assert open_sealed([new], sealed, "git:2:gitlab.com") is None
    assert open_sealed([os.urandom(32)], sealed, "git:1:gitlab.com") is None
    assert open_sealed([new, old], seal([old], "t", "c"), "c") == ("t", True)
    assert open_sealed([new], "plain", "c") is None


@pytest.mark.parametrize(
    "url",
    [
        "file:///etc",
        "/srv/repo.git",
        "ext::sh -c touch% /tmp/x",
        "-uhttps://example.org/x.git",
        "https://-oProxyCommand=x/repo.git",
        "http://example.org/repo.git",
        "https://localhost/repo.git",
        "https://127.0.0.1/repo.git",
        "https://10.0.0.5/repo.git",
        "https://[::1]/repo.git",
        "https://forge.localhost/repo.git",
        "ftp://example.org/repo.git",
        "",
    ],
)
def test_the_guard_refuses_what_is_not_a_public_https_or_ssh_remote(tmp_path, url):
    with pytest.raises(RemoteRefused):
        parse_remote(url, Settings(data_dir=tmp_path, _env_file=None))


def test_the_guard_keeps_no_credentials_and_lets_the_operator_name_a_forge_of_their_own(tmp_path):
    s = Settings(data_dir=tmp_path, _env_file=None)
    r = parse_remote("https://bob:pw@93.184.215.14/group/repo.git", s)
    assert (r.url, r.scheme, r.host) == ("https://93.184.215.14/group/repo.git", "https", "93.184.215.14")
    assert parse_remote("git@gitlab.com:group/repo.git", s).scheme == "ssh"
    own = Settings(data_dir=tmp_path, git_allowed_hosts="forge.chu.local", _env_file=None)
    assert parse_remote("http://forge.chu.local/repo.git", own, resolve=False).scheme == "http"
    remote = parse_remote("https://93.184.215.14/repo.git", s)
    assert with_token(remote, "a/b") == "https://oauth2:a%2Fb@93.184.215.14/repo.git"
    assert scrub("fatal: https://oauth2:a%2Fb@93.184.215.14/ refused a/b", "a/b") == "fatal: https://93.184.215.14/ refused ***"


# ── A protocol, linked and pushed ──


def test_a_protocol_is_linked_then_its_tree_shown_compared_and_pushed(client, make_user, bare, settings):
    eve = make_user("eve")
    put(client, eve, "p1", doc("p1"))
    url = str(bare)

    r = client.post(f"{API}/verify-remote", headers=eve, json={"url": url})
    assert r.status_code == 200, r.text
    assert r.json()["empty"] is True

    assert client.get(f"{API}/protocol/p1/link", headers=eve).json() == {"linked": False}
    r = client.put(f"{API}/protocol/p1/link", headers=eve, json={"url": url, "branch": "main"})
    assert r.status_code == 200, r.text
    assert r.json()["linked"] and r.json()["reviewedOid"] is None

    first = {"protocol.json": '{"name": "P"}\n', "README.md": "# P\n", "exports/logo.png": b"\x89PNG\0\0binary"}
    r = client.post(f"{API}/protocol/p1/status", headers=eve, files=upload(first))
    assert r.status_code == 200, r.text
    assert {f["path"]: f["status"] for f in r.json()["files"]} == {"README.md": "added", "exports/logo.png": "added", "protocol.json": "added"}

    r = client.post(f"{API}/protocol/p1/push", headers=eve, data={"message": "First version"}, files=upload(first))
    assert r.status_code == 200, r.text
    first_commit = r.json()["commit"]
    assert r.json()["files"] == 3 and r.json()["link"]["syncedOid"] == first_commit
    assert on_remote(bare, "README.md") == "# P\n"
    message = git("--git-dir", str(bare), "log", "-1", "--format=%an|%B", "main")
    assert message.startswith("Study Designer|First version") and "Pushed from Study Designer by Eve." in message

    # The same tree again: nothing to push.
    r = client.post(f"{API}/protocol/p1/push", headers=eve, data={"message": "Again"}, files=upload(first))
    assert (r.status_code, r.json()["commit"], r.json()["files"]) == (200, None, 0)

    second = {"protocol.json": '{"name": "P2"}\n', "exports/logo.png": b"\x89PNG\0\0other"}
    r = client.post(f"{API}/protocol/p1/status", headers=eve, files=upload(second))
    assert {f["path"]: f["status"] for f in r.json()["files"]} == {"README.md": "deleted", "exports/logo.png": "modified", "protocol.json": "modified"}
    r = client.post(f"{API}/protocol/p1/diff", headers=eve, data={"path": "protocol.json"}, files=upload(second))
    assert r.json() == {"path": "protocol.json", "before": '{"name": "P"}\n', "after": '{"name": "P2"}\n', "binary": False}
    r = client.post(f"{API}/protocol/p1/diff", headers=eve, data={"path": "exports/logo.png"}, files=upload(second))
    assert r.json()["binary"] is True and r.json()["before"] is None

    # Only the files picked go: the deletion of README.md waits.
    r = client.post(f"{API}/protocol/p1/push", headers=eve, data={"message": "Name", "paths": json.dumps(["protocol.json"])}, files=upload(second))
    assert r.json()["files"] == 1
    assert on_remote(bare, "protocol.json") == '{"name": "P2"}\n'
    assert on_remote(bare, "README.md") == "# P\n"
    logo = subprocess.run(["git", "--git-dir", str(bare), "show", "main:exports/logo.png"], check=True, capture_output=True).stdout
    assert logo == b"\x89PNG\0\0binary"


def test_a_push_over_someone_elses_is_refused_until_the_user_overwrites_it(client, make_user, bare, tmp_path):
    eve = make_user("eve")
    put(client, eve, "p1", doc("p1"))
    client.put(f"{API}/protocol/p1/link", headers=eve, json={"url": str(bare), "branch": "main"})
    client.post(f"{API}/protocol/p1/push", headers=eve, data={"message": "First"}, files=upload({"a.txt": "a\n"}))

    # Someone pushes from elsewhere.
    clone = tmp_path / "clone"
    git("clone", "-q", str(bare), str(clone))
    (clone / "b.txt").write_text("theirs\n")
    git("add", "b.txt", cwd=clone)
    git("commit", "-q", "-m", "Theirs", cwd=clone)
    git("push", "-q", "origin", "main", cwd=clone)
    theirs = git("rev-parse", "HEAD", cwd=clone).strip()

    state = client.get(f"{API}/protocol/p1/sync-state", headers=eve).json()
    assert state["behind"] is True and state["remoteHead"] == theirs

    r = client.post(f"{API}/protocol/p1/push", headers=eve, data={"message": "Mine"}, files=upload({"a.txt": "mine\n"}))
    assert r.status_code == 409 and r.json()["detail"]["code"] == "pull_required"
    assert git("--git-dir", str(bare), "rev-parse", "main").strip() == theirs

    r = client.post(f"{API}/protocol/p1/push", headers=eve, data={"message": "Mine", "overwrite": "true"}, files=upload({"a.txt": "mine\n"}))
    assert r.status_code == 200, r.text
    assert on_remote(bare, "a.txt") == "mine\n"
    # Overwritten: their file is gone from the branch, their commit kept in its history.
    assert git("--git-dir", str(bare), "ls-tree", "--name-only", "main").split() == ["a.txt"]
    assert theirs in git("--git-dir", str(bare), "log", "--format=%H", "main")
    assert client.get(f"{API}/protocol/p1/sync-state", headers=eve).json()["behind"] is False


@pytest.mark.parametrize("name", ["../evil.txt", "/abs.txt", ".git/config", "sub/.git/hooks/x", ".gitmodules", "a\\b.txt"])
def test_a_tree_holding_a_path_out_of_the_repository_is_refused(client, make_user, bare, settings, name):
    eve = make_user("eve")
    put(client, eve, "p1", doc("p1"))
    client.put(f"{API}/protocol/p1/link", headers=eve, json={"url": str(bare), "branch": "main"})
    r = client.post(f"{API}/protocol/p1/status", headers=eve, files=upload({"ok.txt": "ok", name: "x"}))
    assert r.status_code == 422 and r.json()["detail"]["code"] == "bad_tree"
    assert not (settings.data_dir / "git" / "evil.txt").exists()
    r = client.post(f"{API}/protocol/p1/status", headers=eve, files={"tree": ("tree.zip", b"not a zip", "application/zip")})
    assert r.json()["detail"]["code"] == "bad_tree"


def test_who_may_read_link_and_push(client, admin, make_user, bare):
    eve, ivy, bob = make_user("eve"), make_user("ivy", "investigator"), make_user("bob", "viewer")
    put(client, eve, "p1", doc("p1"))
    client.put("/api/v1/protocols/p1/members", headers=eve, json={"members": [{"userId": eve.id, "role": "owner"}, {"userId": bob.id, "role": "editor"}]})
    link = {"url": str(bare), "branch": "main"}

    # A member whose role has no git:sync reads the link, but neither links nor pushes.
    assert client.get(f"{API}/protocol/p1/link", headers=bob).status_code == 200
    assert client.put(f"{API}/protocol/p1/link", headers=bob, json=link).status_code == 403
    assert client.post(f"{API}/verify-remote", headers=bob, json={"url": str(bare)}).status_code == 403
    # Not a member: no such protocol.
    assert client.get(f"{API}/protocol/p1/link", headers=ivy).status_code == 404
    # The instance: the admin only.
    assert client.get(f"{API}/instance/instance/link", headers=eve).status_code == 403
    assert client.put(f"{API}/instance/instance/link", headers=admin, json=link).status_code == 200
    # A template: library:edit and git:sync (the investigator has the second only).
    assert client.put(f"{API}/template/tpl-1/link", headers=ivy, json=link).status_code == 403
    assert client.put(f"{API}/template/tpl-1/link", headers=eve, json=link).status_code == 200
    assert client.put(f"{API}/data-model/x/link", headers=eve, json=link).status_code == 404
    assert client.put(f"{API}/template/bad%20id/link", headers=eve, json=link).status_code == 404
    assert client.get(API, headers=bob).json()["maySync"] is False
    assert client.get(API, headers=eve).json()["maySync"] is True


def test_a_link_is_refused_a_remote_out_of_bounds_and_a_bad_branch(client, make_user, bare):
    eve = make_user("eve")
    put(client, eve, "p1", doc("p1"))
    r = client.put(f"{API}/protocol/p1/link", headers=eve, json={"url": "https://127.0.0.1/r.git", "branch": "main"})
    assert r.json()["detail"]["code"] == "internal_host"
    r = client.put(f"{API}/protocol/p1/link", headers=eve, json={"url": str(bare), "branch": "-main"})
    assert r.json()["detail"]["code"] == "bad_branch"
    r = client.post(f"{API}/protocol/p1/push", headers=eve, data={"message": "x"}, files=upload({"a": "a"}))
    assert r.json()["detail"]["code"] == "not_linked"


def test_unlinked_or_deleted_the_working_copy_goes_and_the_repository_stays(client, make_user, bare, settings):
    eve = make_user("eve")
    put(client, eve, "p1", doc("p1"))
    client.put(f"{API}/protocol/p1/link", headers=eve, json={"url": str(bare), "branch": "main"})
    client.post(f"{API}/protocol/p1/push", headers=eve, data={"message": "First"}, files=upload({"a.txt": "a"}))
    work = settings.data_dir / "git" / "protocol" / "p1"
    assert (work / ".git").is_dir()

    assert client.delete("/api/v1/protocols/p1", headers=eve).status_code == 204
    assert not work.exists()
    put(client, eve, "p1", doc("p1"))
    assert client.get(f"{API}/protocol/p1/link", headers=eve).json() == {"linked": False}
    assert on_remote(bare, "a.txt") == "a"


def test_a_token_is_kept_sealed_per_user_and_host_and_never_sent_back(client, app, make_user):
    eve, bob = make_user("eve"), make_user("bob")
    assert client.put(f"{API}/host-token", headers=eve, json={"host": "GitLab.com", "token": "glpat-123"}).status_code == 204
    r = client.get(f"{API}/host-token", headers=eve, params={"host": "gitlab.com"})
    assert r.json() == {"host": "gitlab.com", "set": True}
    assert "glpat-123" not in r.text
    assert client.get(f"{API}/host-token", headers=bob, params={"host": "gitlab.com"}).json()["set"] is False
    with app.state.sessions() as db:
        row = db.get(GitCredential, (eve.id, "gitlab.com"))
        assert "glpat-123" not in row.secret
    assert client.put(f"{API}/host-token", headers=eve, json={"host": "a/b", "token": "x"}).status_code == 422
    client.delete(f"{API}/host-token", headers=eve, params={"host": "gitlab.com"})
    assert client.get(f"{API}/host-token", headers=eve, params={"host": "gitlab.com"}).json()["set"] is False


def test_turned_off_git_answers_404_and_health_says_so(tmp_path):
    app = create_app(Settings(data_dir=tmp_path / "data", git_enabled=False, _env_file=None))
    with TestClient(app) as c:
        assert c.get("/api/v1/health").json()["git"] is False
        assert c.get(API).status_code in (401, 404)
        r = c.post("/api/v1/setup/initialize", json={"username": "admin", "password": "a long enough password"})
        headers = {"Authorization": f"Bearer {r.json()['access_token']}"}
        assert c.get(API, headers=headers).json()["detail"]["code"] == "git_disabled"


def test_health_says_git_is_on(client):
    assert client.get("/api/v1/health").json()["git"] is True
