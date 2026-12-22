"""The instance's libraries and settings, one document per kind, each with its revision.

Every account reads them; the libraries are written by `library:edit` (editors and the admin), the
instance's settings by `instance:edit` (the admin). A kind never written answers `body: null`, and
the site reads it as a first visit does: its default content.
"""

from __future__ import annotations

from datetime import timedelta
from typing import Any

from fastapi import APIRouter, Depends
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.orm import Session

from app import activity
from app.config import Settings
from app.db import get_db
from app.deps import current_user, get_settings, refusal, require
from app.models import Activity, Library, User, now
from app.permissions import allows
from app.schemas import display_name

router = APIRouter(prefix="/libraries", tags=["libraries"])

KINDS: dict[str, str] = {
    "people": "library:edit",
    "organizations": "library:edit",
    "data-models": "library:edit",
    "cost-tables": "library:edit",
    "protocol-templates": "library:edit",
    "badge-categories": "library:edit",
    "protocol-statuses": "instance:edit",
    "member-functions": "instance:edit",
    "dashboards": "instance:edit",
    "instance-info": "instance:edit",
    "instance-organization": "instance:edit",
    "catalogs": "instance:edit",
}


class LibraryWrite(BaseModel):
    body: Any = None
    revision: int | None = None


def _kind(kind: str) -> str:
    if kind not in KINDS:
        raise refusal(404, "unknown_kind", "No such library.")
    return kind


def library_out(db: Session, kind: str, row: Library | None) -> dict:
    by = db.get(User, row.updated_by) if row and row.updated_by else None
    return {
        "kind": kind,
        "revision": row.revision if row else 0,
        "body": row.body if row else None,
        "updatedAt": row.updated_at.isoformat() if row else None,
        "updatedBy": display_name(by) if by else None,
    }


@router.get("")
def list_libraries(user: User = Depends(current_user), db: Session = Depends(get_db)) -> list[dict]:
    rows = {r.kind: r for r in db.scalars(select(Library))}
    return [library_out(db, k, rows.get(k)) | {"writable": allows(user.role, p)} for k, p in KINDS.items()]


@router.get("/{kind}")
def get_library(kind: str, user: User = Depends(current_user), db: Session = Depends(get_db)) -> dict:
    return library_out(db, _kind(kind), db.get(Library, kind)) | {"writable": allows(user.role, KINDS[kind])}


@router.put("/{kind}")
def put_library(kind: str, write: LibraryWrite, user: User = Depends(current_user), db: Session = Depends(get_db), settings: Settings = Depends(get_settings)) -> dict:
    permission = KINDS[_kind(kind)]
    if not allows(user.role, permission):
        raise refusal(403, "forbidden", "Your role does not allow editing this.", permission=permission)
    row = db.get(Library, kind)
    current = row.revision if row else 0
    if (write.revision or 0) != current:
        raise refusal(409, "revision_conflict", "This changed since the edit began.", current=library_out(db, kind, row))
    if row is None:
        row = Library(kind=kind, revision=0)
        db.add(row)
    row.body = write.body
    row.revision = current + 1
    row.updated_by = user.id
    row.updated_at = now()
    # One line per account and kind every ten minutes: an edit typed letter by letter is one change.
    recent = db.scalar(
        select(Activity.id).where(Activity.user_id == user.id, Activity.action == "library.update", Activity.target_id == kind, Activity.at >= now() - timedelta(minutes=10))
    )
    if not recent:
        activity.log(db, user, "library.update", "library", kind, retention_days=settings.activity_retention_days)
    db.commit()
    return library_out(db, kind, row) | {"writable": True}


@router.delete("/{kind}", status_code=204)
def reset_library(kind: str, user: User = Depends(require("instance:reset")), db: Session = Depends(get_db), settings: Settings = Depends(get_settings)) -> None:
    row = db.get(Library, _kind(kind))
    if row:
        db.delete(row)
    activity.log(db, user, "instance.reset", "library", kind, retention_days=settings.activity_retention_days)
    db.commit()
