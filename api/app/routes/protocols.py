"""The protocols: each a document with an envelope, read by its members (or by every account when
shared with the instance), written with the revision it was based on.

A write based on a revision that has moved is refused with a 409 carrying the protocol as stored,
for the site to merge section by section and write again (dual-mode-plan.md, §3.4).
"""

from __future__ import annotations

import json
import shutil
from datetime import timedelta
from typing import Annotated

from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel, Field
from sqlalchemy import delete, or_, select
from sqlalchemy.orm import Session

from app import activity
from app.config import Settings
from app.db import get_db
from app.deps import current_user, get_settings, refusal, require
from app.git_service import remove_work_dir
from app.models import GitRemote, Library, Presence, Protocol, ProtocolMember, User, now
from app.permissions import allows
from app.schemas import display_name

router = APIRouter(prefix="/protocols", tags=["protocols"])

MEMBER_ROLES = ("owner", "editor", "viewer")
RANK = {"viewer": 1, "editor": 2, "owner": 3}
PRESENCE_WINDOW = timedelta(seconds=30)


# The facets are a line per protocol: far smaller than its document.
MAX_FACETS_BYTES = 64 * 1024


class ProtocolWrite(BaseModel):
    body: dict
    # The revision the write is based on; None for a new protocol.
    revision: int | None = None
    format_version: int = 0
    # What the statistics count, worked out by the page; kept as they were when absent.
    facets: dict | None = None


class FacetsWrite(BaseModel):
    facets: dict


def _check_facets(facets: dict | None) -> None:
    if facets is not None and len(json.dumps(facets)) > MAX_FACETS_BYTES:
        raise refusal(413, "facets_too_large", "The protocol's facets are too large.", limit=MAX_FACETS_BYTES)


class Member(BaseModel):
    userId: int
    role: str
    functions: list[Annotated[str, Field(min_length=1, max_length=60)]] = Field(default_factory=list, max_length=20)


class Sharing(BaseModel):
    members: list[Member]
    visibility: str = "members"


def role_in(db: Session, user: User, protocol: Protocol) -> str | None:
    """The user's role in the protocol: `owner` for whoever may edit every protocol (the admin),
    else their membership's, else `viewer` when it is shared with the instance or when they may read
    every protocol (a reviewer)."""
    if allows(user, "protocol:edit-any"):
        return "owner"
    m = db.get(ProtocolMember, (protocol.id, user.id))
    if m:
        # A role without `protocol:write` (a viewer, a reviewer) never writes, whatever a membership says.
        return m.role if allows(user, "protocol:write") else "viewer"
    return "viewer" if protocol.visibility == "instance" or allows(user, "protocol:read-any") else None


def _names(db: Session, ids: set[int | None]) -> dict[int, str]:
    ids = {i for i in ids if i}
    if not ids:
        return {}
    return {u.id: display_name(u) for u in db.scalars(select(User).where(User.id.in_(ids)))}


def _functions(db: Session, protocol_ids: list[str]) -> dict[str, list[dict]]:
    """Each protocol's members who hold a function in it, with their names: its assignees and the
    like, which the cards and the filters show."""
    rows = list(db.scalars(select(ProtocolMember).where(ProtocolMember.protocol_id.in_(protocol_ids))))
    held = [m for m in rows if m.functions]
    names = _names(db, {m.user_id for m in held})
    out: dict[str, list[dict]] = {}
    for m in held:
        out.setdefault(m.protocol_id, []).append({"userId": m.user_id, "displayName": names.get(m.user_id, ""), "functions": list(m.functions)})
    return out


def protocol_out(db: Session, p: Protocol, role: str | None, names: dict[int, str] | None = None, functions: dict[str, list[dict]] | None = None) -> dict:
    names = names if names is not None else _names(db, {p.created_by, p.updated_by})
    functions = functions if functions is not None else _functions(db, [p.id])
    return {
        "id": p.id,
        "lineageId": p.lineage_id,
        "revision": p.revision,
        "formatVersion": p.format_version,
        "visibility": p.visibility,
        "role": role,
        "createdBy": names.get(p.created_by) if p.created_by else None,
        "updatedBy": names.get(p.updated_by) if p.updated_by else None,
        "updatedById": p.updated_by,
        "updatedAt": p.updated_at.isoformat(),
        "functions": functions.get(p.id, []),
        "body": p.body,
    }


def readable(db: Session, user: User):  # noqa: ANN201
    q = select(Protocol)
    if allows(user, "protocol:read-any") or allows(user, "protocol:edit-any"):
        return q
    member_of = select(ProtocolMember.protocol_id).where(ProtocolMember.user_id == user.id)
    return q.where(or_(Protocol.id.in_(member_of), Protocol.visibility == "instance"))


def _get(db: Session, user: User, protocol_id: str, at_least: str = "viewer") -> tuple[Protocol, str]:
    p = db.get(Protocol, protocol_id)
    role = role_in(db, user, p) if p else None
    if not p or not role:
        raise refusal(404, "not_found", "No such protocol, or it is not shared with you.")
    if RANK[role] < RANK[at_least]:
        raise refusal(403, "forbidden", f"Your role in this protocol ({role}) does not allow this.", role=role)
    return p, role


@router.get("")
def list_protocols(user: User = Depends(current_user), db: Session = Depends(get_db)) -> list[dict]:
    rows = list(db.scalars(readable(db, user).order_by(Protocol.created_at)))
    names = _names(db, {i for p in rows for i in (p.created_by, p.updated_by)})
    functions = _functions(db, [p.id for p in rows])
    return [protocol_out(db, p, role_in(db, user, p), names, functions) for p in rows]


@router.get("/revisions")
def revisions(open: str | None = Query(None, max_length=100), user: User = Depends(current_user), db: Session = Depends(get_db)) -> dict:
    """Each readable protocol's revision, for the site to notice what changed, and, for the protocol
    it has open (`open`), who else has it open; its own presence is recorded by the call."""
    rows = db.execute(readable(db, user).with_only_columns(Protocol.id, Protocol.revision, Protocol.updated_by)).all()
    present: list[dict] = []
    if open and any(r.id == open for r in rows):
        mark = db.get(Presence, (open, user.id))
        if mark:
            mark.seen_at = now()
        else:
            db.add(Presence(protocol_id=open, user_id=user.id))
        db.commit()
        since = now() - PRESENCE_WINDOW
        others = db.scalars(select(Presence).where(Presence.protocol_id == open, Presence.user_id != user.id, Presence.seen_at >= since))
        names = _names(db, {o.user_id for o in others})
        present = [{"userId": i, "displayName": n} for i, n in names.items()]
    return {"revisions": {r.id: r.revision for r in rows}, "present": present}


@router.get("/open")
def open_protocols(user: User = Depends(current_user), db: Session = Depends(get_db)) -> dict:
    """The protocols the caller has open in a page now (its presence of the last 30 s), most recent
    first: what an agent acting for them takes "this protocol" to be (mcp-plan.md)."""
    since = now() - PRESENCE_WINDOW
    rows = db.execute(
        select(Protocol.id, Protocol.name)
        .join(Presence, Presence.protocol_id == Protocol.id)
        .where(Presence.user_id == user.id, Presence.seen_at >= since)
        .order_by(Presence.seen_at.desc())
    ).all()
    return {"protocols": [{"id": r.id, "name": r.name} for r in rows]}


@router.get("/facets")
def facets(user: User = Depends(require("stats:read")), db: Session = Depends(get_db)) -> list[dict]:
    """Every protocol's facets and members' functions, for the statistics: not the documents. A
    protocol no page has sent facets for yet comes with `facets` None."""
    rows = list(db.execute(select(Protocol.id, Protocol.facets, Protocol.created_at, Protocol.updated_at).order_by(Protocol.created_at)))
    functions = _functions(db, [r.id for r in rows])
    return [
        {"id": r.id, "facets": r.facets, "createdAt": r.created_at.isoformat(), "updatedAt": r.updated_at.isoformat(), "functions": functions.get(r.id, [])}
        for r in rows
    ]


@router.get("/{protocol_id}")
def get_protocol(protocol_id: str, user: User = Depends(current_user), db: Session = Depends(get_db)) -> dict:
    p, role = _get(db, user, protocol_id)
    return protocol_out(db, p, role)


def _check_envelope(protocol_id: str, body: dict) -> None:
    if body.get("id") != protocol_id:
        raise refusal(422, "envelope_mismatch", "The document's id is not the protocol's.")
    if not isinstance(body.get("lineageId"), str) or not body["lineageId"]:
        raise refusal(422, "envelope_invalid", "The document has no lineage.")


# The statuses only the research team sets when the instance has configured none (the site's defaults).
DEFAULT_RESTRICTED = {"approved"}


def _status(body: dict) -> str:
    info = body.get("generalInfo")
    status = info.get("status") if isinstance(info, dict) else None
    return status if isinstance(status, str) else ""


def restricted_statuses(db: Session) -> set[str]:
    """The statuses the instance reserves to the research team (library `protocol-statuses`)."""
    row = db.get(Library, "protocol-statuses")
    body = row.body if row else None
    if isinstance(body, str):
        try:
            body = json.loads(body)
        except ValueError:
            body = None
    statuses = body.get("statuses") if isinstance(body, dict) else body
    if not isinstance(statuses, list) or not statuses:
        return set(DEFAULT_RESTRICTED)
    return {s["id"] for s in statuses if isinstance(s, dict) and isinstance(s.get("id"), str) and s.get("restricted") is True}


def _check_status_change(db: Session, user: User, before: str, after: str) -> None:
    """Setting a reserved status, or leaving one, needs `status:restricted`."""
    if before == after or allows(user, "status:restricted"):
        return
    reserved = restricted_statuses(db)
    if before in reserved or after in reserved:
        raise refusal(403, "status_restricted", "This status is set by the research team.", permission="status:restricted")


@router.put("/{protocol_id}")
def put_protocol(protocol_id: str, write: ProtocolWrite, user: User = Depends(current_user), db: Session = Depends(get_db), settings: Settings = Depends(get_settings)) -> dict:
    _check_envelope(protocol_id, write.body)
    _check_facets(write.facets)
    p = db.get(Protocol, protocol_id)
    name = str(write.body.get("name") or "")[:500]
    if p is None:
        if not allows(user, "protocol:create"):
            raise refusal(403, "forbidden", "Your role does not allow creating protocols.", permission="protocol:create")
        _check_status_change(db, user, "", _status(write.body))
        p = Protocol(id=protocol_id, lineage_id=write.body["lineageId"], name=name, format_version=write.format_version, body=write.body, facets=write.facets, created_by=user.id, updated_by=user.id)
        db.add(p)
        db.add(ProtocolMember(protocol_id=protocol_id, user_id=user.id, role="owner"))
        activity.log(db, user, "protocol.create", "protocol", protocol_id, name=name, retention_days=settings.activity_retention_days)
        db.commit()
        return protocol_out(db, p, "owner")
    role = role_in(db, user, p)
    if not role:
        # Another's protocol, not shared: its id says nothing.
        raise refusal(409, "id_taken", "Another protocol has this id.")
    if RANK[role] < RANK["editor"]:
        raise refusal(403, "forbidden", "You read this protocol; you do not edit it.", role=role)
    if write.revision != p.revision:
        raise refusal(409, "revision_conflict", "The protocol changed since this edit began.", current=protocol_out(db, p, role))
    before, after = _status(p.body), _status(write.body)
    _check_status_change(db, user, before, after)
    if before != after:
        activity.log(db, user, "protocol.status", "protocol", protocol_id, name=name, **{"from": before, "to": after}, retention_days=settings.activity_retention_days)
    p.body = write.body
    if write.facets is not None:
        p.facets = write.facets
    p.name = name
    p.lineage_id = write.body["lineageId"]
    p.format_version = write.format_version
    p.revision += 1
    p.updated_by = user.id
    p.updated_at = now()
    db.commit()
    return protocol_out(db, p, role)


@router.put("/{protocol_id}/facets", status_code=204)
def put_facets(protocol_id: str, write: FacetsWrite, user: User = Depends(current_user), db: Session = Depends(get_db)) -> None:
    """The facets alone, worked out again from the document (the statistics' *Recompute*): the
    document and its revision do not change."""
    _check_facets(write.facets)
    p, _ = _get(db, user, protocol_id, at_least="editor")
    p.facets = write.facets
    db.commit()


@router.delete("/{protocol_id}", status_code=204)
def delete_protocol(protocol_id: str, user: User = Depends(current_user), db: Session = Depends(get_db), settings: Settings = Depends(get_settings)) -> None:
    p, _ = _get(db, user, protocol_id, "owner")
    activity.log(db, user, "protocol.delete", "protocol", protocol_id, name=p.name, retention_days=settings.activity_retention_days)
    db.delete(p)
    # Its link to a repository and its working copy go with it; the repository stays.
    db.execute(delete(GitRemote).where(GitRemote.scope == "protocol", GitRemote.entity_id == protocol_id))
    db.commit()
    remove_work_dir(settings, "protocol", protocol_id)


@router.delete("", status_code=204)
def delete_all(user: User = Depends(require("instance:reset")), db: Session = Depends(get_db), settings: Settings = Depends(get_settings)) -> None:
    """The instance's reset of its protocols, by the admin."""
    db.execute(delete(Protocol))
    db.execute(delete(GitRemote).where(GitRemote.scope == "protocol"))
    activity.log(db, user, "instance.reset", "protocols", retention_days=settings.activity_retention_days)
    db.commit()
    shutil.rmtree(settings.data_dir / "git" / "protocol", ignore_errors=True)


@router.get("/{protocol_id}/members")
def members(protocol_id: str, user: User = Depends(current_user), db: Session = Depends(get_db)) -> dict:
    p, _ = _get(db, user, protocol_id)
    rows = list(db.scalars(select(ProtocolMember).where(ProtocolMember.protocol_id == protocol_id)))
    names = _names(db, {m.user_id for m in rows})
    return {"visibility": p.visibility, "members": [{"userId": m.user_id, "role": m.role, "functions": list(m.functions or []), "displayName": names.get(m.user_id, "")} for m in rows]}


@router.put("/{protocol_id}/members")
def share(protocol_id: str, body: Sharing, user: User = Depends(current_user), db: Session = Depends(get_db), settings: Settings = Depends(get_settings)) -> dict:
    p, _ = _get(db, user, protocol_id, "owner")
    if body.visibility not in ("members", "instance"):
        raise refusal(422, "unknown_visibility", "No such visibility.")
    wanted = {m.userId: m.role for m in body.members}
    held = {m.userId: list(dict.fromkeys(m.functions)) for m in body.members}
    if any(r not in MEMBER_ROLES for r in wanted.values()):
        raise refusal(422, "unknown_role", "No such role in a protocol.")
    if "owner" not in wanted.values():
        raise refusal(422, "no_owner", "A protocol keeps an owner.")
    known = set(db.scalars(select(User.id).where(User.id.in_(wanted))))
    if known != set(wanted):
        raise refusal(422, "unknown_user", "No such account.")
    db.execute(delete(ProtocolMember).where(ProtocolMember.protocol_id == protocol_id))
    for uid, role in wanted.items():
        db.add(ProtocolMember(protocol_id=protocol_id, user_id=uid, role=role, functions=held[uid]))
    p.visibility = body.visibility
    activity.log(db, user, "protocol.share", "protocol", protocol_id, visibility=body.visibility, members=wanted, functions={k: v for k, v in held.items() if v}, retention_days=settings.activity_retention_days)
    db.commit()
    return members(protocol_id, user, db)
