"""The files: attachments and the Word files of templates. The bytes are kept by their SHA-256 in
the data folder (`_files/`), written to a temporary file then moved, so a file is never half there.

Their ids are the site's (random UUIDs). Every account reads a file it knows the id of: the
documents that name it are where the rights are. `file:write` uploads and removes them. A file no
document names any more, a day after its upload, goes with the orphans (`collect_orphans`).
"""

from __future__ import annotations

import hashlib
import json
import os
import tempfile
from datetime import timedelta
from pathlib import Path

from fastapi import APIRouter, Depends, File, Form, Query, UploadFile
from fastapi.responses import FileResponse
from sqlalchemy import cast, delete, func, select
from sqlalchemy.orm import Session
from sqlalchemy.types import Text

from app import activity
from app.config import Settings
from app.db import get_db
from app.deps import current_user, get_settings, refusal, require
from app.models import Library, Protocol, StoredFile, User, now

router = APIRouter(prefix="/files", tags=["files"])

SCOPES = ("attachment", "word-template")
ORPHAN_AGE = timedelta(days=1)


def blob_dir(settings: Settings) -> Path:
    d = settings.data_dir / "_files"
    d.mkdir(parents=True, exist_ok=True)
    return d


def file_out(f: StoredFile) -> dict:
    return {"id": f.id, "sha256": f.sha256, "size": f.size, "contentType": f.content_type, "scope": f.scope, "meta": f.meta, "createdAt": f.created_at.isoformat()}


@router.get("")
def list_files(scope: str = Query("word-template"), _: User = Depends(current_user), db: Session = Depends(get_db)) -> list[dict]:
    return [file_out(f) for f in db.scalars(select(StoredFile).where(StoredFile.scope == scope).order_by(StoredFile.created_at))]


@router.put("/{file_id}")
async def put_file(
    file_id: str,
    file: UploadFile = File(...),
    scope: str = Form("attachment"),
    meta: str = Form("{}"),
    user: User = Depends(require("file:write")),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> dict:
    if scope not in SCOPES:
        raise refusal(422, "unknown_scope", "No such kind of file.")
    if len(file_id) > 100 or not file_id.replace("-", "").replace("_", "").isalnum():
        raise refusal(422, "invalid_id", "A file's id is letters, digits, - and _.")
    try:
        details = json.loads(meta)
        if not isinstance(details, dict):
            raise ValueError
    except ValueError:
        raise refusal(422, "invalid_meta", "The file's details are not a JSON object.") from None
    digest = hashlib.sha256()
    size = 0
    folder = blob_dir(settings)
    fd, tmp = tempfile.mkstemp(dir=folder, prefix=".upload-")
    try:
        with os.fdopen(fd, "wb") as out:
            while chunk := await file.read(1024 * 1024):
                size += len(chunk)
                if size > settings.max_file_mb * 1024 * 1024:
                    raise refusal(413, "body_too_large", "The file is too large.")
                digest.update(chunk)
                out.write(chunk)
        sha = digest.hexdigest()
        target = folder / sha
        if target.exists():
            os.unlink(tmp)
        else:
            os.replace(tmp, target)
    except BaseException:
        if os.path.exists(tmp):
            os.unlink(tmp)
        raise
    row = db.get(StoredFile, file_id)
    if row is None:
        row = StoredFile(id=file_id, created_by=user.id)
        db.add(row)
    row.sha256, row.size, row.scope, row.meta = sha, size, scope, details
    row.content_type = (file.content_type or "application/octet-stream")[:200]
    row.created_at = now()
    db.commit()
    return file_out(row)


@router.get("/{file_id}")
def get_file(file_id: str, _: User = Depends(current_user), db: Session = Depends(get_db), settings: Settings = Depends(get_settings)) -> FileResponse:
    row = db.get(StoredFile, file_id)
    path = blob_dir(settings) / row.sha256 if row else None
    if not row or not path or not path.exists():
        raise refusal(404, "not_found", "No such file.")
    # Never shown by the browser as a page of this origin: downloaded, or read as bytes by the site.
    # Its type travels beside it (X-SD-Content-Type), for the site to make a blob: of that type.
    headers = {"Content-Security-Policy": "sandbox", "X-Content-Type-Options": "nosniff", "X-SD-Content-Type": row.content_type}
    return FileResponse(path, media_type="application/octet-stream", headers=headers)


@router.delete("/{file_id}", status_code=204)
def delete_file(file_id: str, _: User = Depends(require("file:write")), db: Session = Depends(get_db), settings: Settings = Depends(get_settings)) -> None:
    row = db.get(StoredFile, file_id)
    if row:
        db.delete(row)
        db.commit()
        _drop_unused_blobs(db, settings, {row.sha256})


@router.post("/gc")
def gc(user: User = Depends(require("instance:reset")), db: Session = Depends(get_db), settings: Settings = Depends(get_settings)) -> dict:
    removed = collect_orphans(db, settings)
    activity.log(db, user, "files.gc", removed=removed, retention_days=settings.activity_retention_days)
    db.commit()
    return {"removed": removed}


def _named_anywhere(db: Session, file_id: str) -> bool:
    pattern = f'%"{file_id}"%'
    for model, column in ((Protocol, Protocol.body), (Library, Library.body)):
        if db.scalar(select(func.count()).select_from(model).where(cast(column, Text).like(pattern))):
            return True
    return False


def collect_orphans(db: Session, settings: Settings) -> int:
    """Removes the attachments no protocol or library names, a day after their upload."""
    old = list(db.scalars(select(StoredFile).where(StoredFile.scope == "attachment", StoredFile.created_at < now() - ORPHAN_AGE)))
    gone = [f for f in old if not _named_anywhere(db, f.id)]
    for f in gone:
        db.delete(f)
    db.commit()
    _drop_unused_blobs(db, settings, {f.sha256 for f in gone})
    return len(gone)


def _drop_unused_blobs(db: Session, settings: Settings, shas: set[str]) -> None:
    for sha in shas:
        if not db.scalar(select(func.count()).select_from(StoredFile).where(StoredFile.sha256 == sha)):
            (blob_dir(settings) / sha).unlink(missing_ok=True)


@router.delete("", status_code=204)
def reset_files(scope: str = Query(...), user: User = Depends(require("instance:reset")), db: Session = Depends(get_db), settings: Settings = Depends(get_settings)) -> None:
    rows = list(db.scalars(select(StoredFile).where(StoredFile.scope == scope)))
    db.execute(delete(StoredFile).where(StoredFile.scope == scope))
    activity.log(db, user, "instance.reset", "files", scope, retention_days=settings.activity_retention_days)
    db.commit()
    _drop_unused_blobs(db, settings, {r.sha256 for r in rows})
