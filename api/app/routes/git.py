"""Git: an element linked to a repository and pushed there (docs/planning/git-sync-plan.md).

The elements: the instance (its people, organisations and settings, and the links to the others'
repositories), a protocol, a protocol template, a cost table. The page builds the tree (the files
the element's export writes) and sends it as a ZIP; the server lays it over the remote branch in a
working copy (git_service.py) and says what changed, shows a file's diff, or commits and pushes it.
A push is refused while the remote is past the commit the user last decided on (`pull_required`);
`overwrite` takes the remote's head as decided, after the page asked.

The server calls out only on these routes, to the element's remote, through the guard of
git_remote.py. Tokens are per user and host, sealed (crypto.py), never sent back.

Who may: reading the status and diffs, whoever reads the element; linking and pushing, `git:sync`
and the right to edit it (`protocol:write` in the protocol, `library:edit` for a template or a cost
table). The instance: the admin. `SD_GIT_ENABLED=false` turns it all off (404).
"""

from __future__ import annotations

import json

from fastapi import APIRouter, Depends, File, Form, Query, UploadFile
from pydantic import BaseModel, Field
from sqlalchemy import delete
from sqlalchemy.orm import Session

from app import activity
from app.config import Settings
from app.crypto import open_sealed, seal
from app.db import get_db
from app.deps import current_user, get_settings, refusal
from app.git_remote import BRANCH, GitFailed, Remote, RemoteRefused, git_available, parse_remote
from app.git_service import (
    ENTITY_ID,
    SCOPES,
    TreeRefused,
    commit_and_push,
    diff,
    ensure_repo,
    list_branches,
    lock_for,
    remote_head,
    remove_work_dir,
    status,
    work_dir,
)
from app.models import GitCredential, GitRemote, Protocol, User, now
from app.permissions import ADMIN_ROLE, allows
from app.routes.protocols import RANK, role_in
from app.schemas import display_name

router = APIRouter(prefix="/git", tags=["git"])


def enabled(settings: Settings = Depends(get_settings)) -> Settings:
    if not settings.git_enabled:
        raise refusal(404, "git_disabled", "Git is turned off on this instance.")
    return settings


# ── Tokens ──


def _context(user_id: int, host: str) -> str:
    return f"git:{user_id}:{host}"


def token_for(db: Session, settings: Settings, user: User, remote: Remote) -> str | None:
    if remote.scheme not in ("https", "http"):
        return None
    row = db.get(GitCredential, (user.id, remote.host))
    if not row:
        return None
    opened = open_sealed(settings.sealing_keys, row.secret, _context(user.id, remote.host))
    if opened is None:
        return None
    token, old_key = opened
    if old_key:
        row.secret = seal(settings.sealing_keys, token, _context(user.id, remote.host))
        db.commit()
    return token


def _store_token(db: Session, settings: Settings, user: User, host: str, token: str) -> None:
    row = db.get(GitCredential, (user.id, host)) or GitCredential(user_id=user.id, host=host)
    row.secret = seal(settings.sealing_keys, token, _context(user.id, host))
    row.created_at = now()
    db.add(row)


class HostToken(BaseModel):
    host: str = Field(min_length=1, max_length=255)
    token: str = Field(min_length=1, max_length=2048)


def _host(host: str) -> str:
    host = host.strip().lower()
    if not host or any(c in host for c in "/@ \t") or host.startswith("-"):
        raise refusal(422, "bad_host", "Not a host's name.")
    return host


@router.get("")
def git_info(settings: Settings = Depends(enabled), user: User = Depends(current_user)) -> dict:
    return {"enabled": True, "gitAvailable": git_available(), "maySync": allows(user, "git:sync")}


@router.get("/host-token")
def has_token(host: str = Query(max_length=255), settings: Settings = Depends(enabled), user: User = Depends(current_user), db: Session = Depends(get_db)) -> dict:
    return {"host": _host(host), "set": db.get(GitCredential, (user.id, _host(host))) is not None}


@router.put("/host-token", status_code=204)
def put_token(body: HostToken, settings: Settings = Depends(enabled), user: User = Depends(current_user), db: Session = Depends(get_db)) -> None:
    _store_token(db, settings, user, _host(body.host), body.token.strip())
    activity.log(db, user, "git.token", "host", _host(body.host), retention_days=settings.activity_retention_days)
    db.commit()


@router.delete("/host-token", status_code=204)
def delete_token(host: str = Query(max_length=255), settings: Settings = Depends(enabled), user: User = Depends(current_user), db: Session = Depends(get_db)) -> None:
    db.execute(delete(GitCredential).where(GitCredential.user_id == user.id, GitCredential.host == _host(host)))
    db.commit()


def _remote(url: str, settings: Settings) -> Remote:
    try:
        return parse_remote(url, settings)
    except RemoteRefused as err:
        raise refusal(422, err.code, err.message) from None


def _git_error(err: GitFailed, token: str | None, remote: Remote) -> Exception:
    text = (str(err) + " " + err.stderr).lower()
    if any(k in text for k in ("authentication", "could not read username", "403", "401", "access denied", "not found", "permission denied")):
        return refusal(403 if token else 401, "auth_required" if not token else "auth_failed", "The remote asks for a token, or refused this one.", host=remote.host)
    return refusal(502, "remote_failed", f"The remote failed: {err}")


class VerifyRemote(BaseModel):
    url: str = Field(min_length=1, max_length=1024)
    token: str | None = Field(default=None, max_length=2048)


@router.post("/verify-remote")
def verify_remote(body: VerifyRemote, settings: Settings = Depends(enabled), user: User = Depends(current_user), db: Session = Depends(get_db)) -> dict:
    """The repository's branches and its default one; the token, when it opened it, kept for the host."""
    if not allows(user, "git:sync"):
        raise refusal(403, "forbidden", "Your role does not allow this.", permission="git:sync")
    remote = _remote(body.url, settings)
    token = (body.token or "").strip() or token_for(db, settings, user, remote)
    try:
        branches, default = list_branches(settings, remote, token)
    except GitFailed as err:
        raise _git_error(err, token, remote) from None
    if body.token and body.token.strip() and remote.scheme in ("https", "http"):
        _store_token(db, settings, user, remote.host, body.token.strip())
        db.commit()
    return {"url": remote.url, "host": remote.host, "scheme": remote.scheme, "branches": branches, "defaultBranch": default, "empty": not branches, "tokenSet": db.get(GitCredential, (user.id, remote.host)) is not None}


# ── An element ──


def _check(db: Session, user: User, scope: str, entity_id: str, write: bool) -> str:
    """The element's key in `git_remotes` once the user may read it (or, `write`, link and push it)."""
    if scope not in SCOPES:
        raise refusal(404, "not_found", "No such kind of element.")
    if scope == "instance":
        if user.role != ADMIN_ROLE:
            raise refusal(403, "forbidden", "Only the admin versions the instance.")
        return ""
    if not ENTITY_ID.match(entity_id):
        raise refusal(404, "not_found", "No such element.")
    if scope == "protocol":
        p = db.get(Protocol, entity_id)
        role = role_in(db, user, p) if p else None
        if not p or not role:
            raise refusal(404, "not_found", "No such protocol, or it is not shared with you.")
        if write and (RANK[role] < RANK["editor"] or not allows(user, "git:sync")):
            raise refusal(403, "forbidden", "Your role does not allow pushing this protocol.", permission="git:sync")
    elif write and not (allows(user, "library:edit") and allows(user, "git:sync")):
        raise refusal(403, "forbidden", "Your role does not allow pushing the libraries.", permission="git:sync")
    return entity_id


def link_out(row: GitRemote | None, db: Session) -> dict:
    if not row:
        return {"linked": False}
    linker = db.get(User, row.linked_by) if row.linked_by else None
    return {
        "linked": True,
        "url": row.url,
        "branch": row.branch,
        "syncedOid": row.synced_oid,
        "reviewedOid": row.reviewed_oid,
        "linkedBy": display_name(linker) if linker else "",
        "linkedAt": row.linked_at.isoformat() if row.linked_at else None,
        "pushedAt": row.pushed_at.isoformat() if row.pushed_at else None,
    }


def _linked(db: Session, scope: str, key: str) -> GitRemote:
    row = db.get(GitRemote, (scope, key))
    if not row:
        raise refusal(409, "not_linked", "This element is not linked to a repository.")
    return row


@router.get("/{scope}/{entity_id}/link")
def get_link(scope: str, entity_id: str, settings: Settings = Depends(enabled), user: User = Depends(current_user), db: Session = Depends(get_db)) -> dict:
    key = _check(db, user, scope, entity_id, write=False)
    return link_out(db.get(GitRemote, (scope, key)), db)


class Link(BaseModel):
    url: str = Field(min_length=1, max_length=1024)
    branch: str = Field(min_length=1, max_length=255)


@router.put("/{scope}/{entity_id}/link")
def put_link(scope: str, entity_id: str, body: Link, settings: Settings = Depends(enabled), user: User = Depends(current_user), db: Session = Depends(get_db)) -> dict:
    key = _check(db, user, scope, entity_id, write=True)
    remote = _remote(body.url, settings)
    if not BRANCH.match(body.branch):
        raise refusal(422, "bad_branch", "Not a branch's name.")
    token = token_for(db, settings, user, remote)
    try:
        head = remote_head(settings, remote, body.branch, token)
    except GitFailed as err:
        raise _git_error(err, token, remote) from None
    row = db.get(GitRemote, (scope, key)) or GitRemote(scope=scope, entity_id=key)
    # Linked, what the branch holds is taken as seen: the first push writes the element's tree over it.
    row.url, row.branch, row.synced_oid, row.reviewed_oid = remote.url, body.branch, None, head
    row.linked_by, row.linked_at = user.id, now()
    db.add(row)
    activity.log(db, user, "git.link", scope, key or "instance", url=remote.url, branch=body.branch, retention_days=settings.activity_retention_days)
    db.commit()
    return link_out(row, db)


@router.delete("/{scope}/{entity_id}/link", status_code=204)
def delete_link(scope: str, entity_id: str, settings: Settings = Depends(enabled), user: User = Depends(current_user), db: Session = Depends(get_db)) -> None:
    key = _check(db, user, scope, entity_id, write=True)
    row = db.get(GitRemote, (scope, key))
    if row:
        activity.log(db, user, "git.unlink", scope, key or "instance", url=row.url, retention_days=settings.activity_retention_days)
        db.delete(row)
        db.commit()
    with lock_for(work_dir(settings, scope, key)):
        remove_work_dir(settings, scope, key)


@router.get("/{scope}/{entity_id}/sync-state")
def sync_state(scope: str, entity_id: str, settings: Settings = Depends(enabled), user: User = Depends(current_user), db: Session = Depends(get_db)) -> dict:
    """Cheap: where the remote branch is, and whether someone pushed since the last decision."""
    key = _check(db, user, scope, entity_id, write=False)
    row = _linked(db, scope, key)
    remote = _remote(row.url, settings)
    token = token_for(db, settings, user, remote)
    try:
        head = remote_head(settings, remote, row.branch, token)
    except GitFailed as err:
        raise _git_error(err, token, remote) from None
    return {"remoteHead": head, "reviewedOid": row.reviewed_oid, "syncedOid": row.synced_oid, "behind": head is not None and head != row.reviewed_oid}


async def _tree(tree: UploadFile, settings: Settings) -> bytes:
    data = await tree.read(settings.git_max_tree_mb * 1024 * 1024 + 1)
    if len(data) > settings.git_max_tree_mb * 1024 * 1024:
        raise refusal(413, "tree_too_large", "The tree is larger than the server accepts.")
    return data


def _run(fn, *args):  # noqa: ANN001, ANN202
    try:
        return fn(*args)
    except TreeRefused as err:
        raise refusal(422, err.code, err.message) from None


@router.post("/{scope}/{entity_id}/status")
async def post_status(scope: str, entity_id: str, tree: UploadFile = File(...), settings: Settings = Depends(enabled), user: User = Depends(current_user), db: Session = Depends(get_db)) -> dict:
    key = _check(db, user, scope, entity_id, write=False)
    row = _linked(db, scope, key)
    remote = _remote(row.url, settings)
    token = token_for(db, settings, user, remote)
    data = await _tree(tree, settings)
    repo = work_dir(settings, scope, key)
    with lock_for(repo):
        try:
            ensure_repo(settings, repo, remote)
            changes, head = _run(status, settings, repo, remote, row.branch, token, data)
        except GitFailed as err:
            raise _git_error(err, token, remote) from None
    return {"files": [c.out() for c in changes], "remoteHead": head, "behind": head is not None and head != row.reviewed_oid}


@router.post("/{scope}/{entity_id}/diff")
async def post_diff(scope: str, entity_id: str, path: str = Form(max_length=1024), old_path: str | None = Form(None, alias="oldPath", max_length=1024), tree: UploadFile = File(...), settings: Settings = Depends(enabled), user: User = Depends(current_user), db: Session = Depends(get_db)) -> dict:
    key = _check(db, user, scope, entity_id, write=False)
    row = _linked(db, scope, key)
    remote = _remote(row.url, settings)
    token = token_for(db, settings, user, remote)
    data = await _tree(tree, settings)
    repo = work_dir(settings, scope, key)
    with lock_for(repo):
        try:
            ensure_repo(settings, repo, remote)
            return _run(diff, settings, repo, remote, row.branch, token, data, path, old_path)
        except GitFailed as err:
            raise _git_error(err, token, remote) from None


@router.post("/{scope}/{entity_id}/push")
async def post_push(
    scope: str,
    entity_id: str,
    message: str = Form(min_length=1, max_length=5000),
    paths: str | None = Form(None, max_length=1_000_000),
    overwrite: bool = Form(False),
    tree: UploadFile = File(...),
    settings: Settings = Depends(enabled),
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
) -> dict:
    key = _check(db, user, scope, entity_id, write=True)
    row = _linked(db, scope, key)
    remote = _remote(row.url, settings)
    token = token_for(db, settings, user, remote)
    picked = None
    if paths is not None:
        try:
            picked = json.loads(paths)
        except ValueError:
            picked = None
        if not isinstance(picked, list) or not all(isinstance(p, str) for p in picked):
            raise refusal(422, "bad_paths", "`paths` is a JSON list of the tree's paths.")
    data = await _tree(tree, settings)
    repo = work_dir(settings, scope, key)
    with lock_for(repo):
        try:
            head = remote_head(settings, remote, row.branch, token)
            if head is not None and head != row.reviewed_oid:
                if not overwrite:
                    raise refusal(409, "pull_required", "Someone pushed to the repository since; this push would write over their work.", remoteHead=head)
                activity.log(db, user, "git.overwrite", scope, key or "instance", url=row.url, remoteHead=head, retention_days=settings.activity_retention_days)
            ensure_repo(settings, repo, remote)
            before, oid, count = _run(commit_and_push, settings, repo, remote, row.branch, token, data, message, display_name(user) or user.username, picked)
        except GitFailed as err:
            raise _git_error(err, token, remote) from None
    if oid:
        row.synced_oid = row.reviewed_oid = oid
        row.pushed_at = now()
        activity.log(db, user, "git.push", scope, key or "instance", url=row.url, branch=row.branch, commit=oid, files=count, retention_days=settings.activity_retention_days)
    elif before is not None:
        row.reviewed_oid = before
    db.commit()
    return {"commit": oid, "files": count, "link": link_out(row, db)}
