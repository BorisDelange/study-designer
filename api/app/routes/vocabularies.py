"""The instance's vocabularies (vocabularies.py) and their import.

Every account reads them: the list, the search, a concept. `vocabulary:import` (the admin's) uploads,
inspects, imports and removes them; `instance:reset` empties them.
An upload and its jobs belong to the account that made them.
"""

from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Depends, Query, Request
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from app import activity
from app import vocabularies as vocab
from app.config import Settings
from app.db import get_db
from app.deps import current_user, get_settings, refusal, require
from app.models import User, Vocabulary

router = APIRouter(tags=["vocabularies"])


class UploadFileIn(BaseModel):
    name: str = Field(min_length=1, max_length=500)
    size: int = Field(ge=0)


class UploadIn(BaseModel):
    files: list[UploadFileIn] = Field(min_length=1, max_length=20)


class ImportIn(BaseModel):
    selected: list[str] | None = None
    conceptCounts: dict[str, int] = Field(default_factory=dict)
    vocabularies: list[dict[str, Any]] = Field(default_factory=list)
    release: str | None = None
    sourceName: str = ""


def _upload(upload_id: str, user: User) -> vocab.Upload:
    upload = vocab.UPLOADS.get(upload_id)
    if not upload or upload.user_id != user.id:
        raise refusal(404, "not_found", "No such upload.")
    return upload


def _complete(upload: vocab.Upload) -> None:
    if any(f["received"] != f["size"] for f in upload.files):
        raise refusal(409, "upload_incomplete", "Some files are not fully uploaded.")


@router.get("/vocabularies")
def list_vocabularies(_: User = Depends(current_user), db: Session = Depends(get_db)) -> list[dict]:
    return [vocab.vocabulary_out(v) for v in db.scalars(select(Vocabulary).order_by(Vocabulary.vocabulary_id))]


@router.get("/vocabularies/{vocabulary_id}/concepts")
def vocabulary_concepts(vocabulary_id: str, limit: int = Query(20000, ge=1, le=50000), _: User = Depends(current_user), db: Session = Depends(get_db), settings: Settings = Depends(get_settings)) -> list[dict]:
    """Every concept of one vocabulary (UCUM's units, a thousand or so), bounded."""
    return vocab.concepts_of(db, settings, vocabulary_id, limit)


@router.get("/concepts")
def search_concepts(
    q: str = Query("", max_length=500),
    vocabulary: list[str] = Query(default_factory=list),
    domain: list[str] = Query(default_factory=list),
    standard: list[str] = Query(default_factory=list),
    limit: int = Query(100, ge=1, le=1000),
    _: User = Depends(current_user),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> dict:
    return vocab.search(db, settings, q, vocabulary, domain, standard, limit)


@router.get("/concepts/{concept_id}")
def get_concept(concept_id: int, _: User = Depends(current_user), db: Session = Depends(get_db), settings: Settings = Depends(get_settings)) -> dict:
    found = vocab.concept(db, settings, concept_id)
    if not found:
        raise refusal(404, "not_found", "No such concept.")
    return found


@router.delete("/vocabularies/{vocabulary_id}", status_code=204)
def remove_vocabulary(vocabulary_id: str, user: User = Depends(require("vocabulary:import")), db: Session = Depends(get_db), settings: Settings = Depends(get_settings)) -> None:
    row = db.get(Vocabulary, vocabulary_id)
    if not row:
        raise refusal(404, "not_found", "No such vocabulary.")
    db.delete(row)
    vocab.remove_files(settings, [vocabulary_id])
    activity.log(db, user, "vocabulary.delete", "vocabulary", vocabulary_id, settings.activity_retention_days)
    db.commit()


@router.delete("/vocabularies", status_code=204)
def remove_all(user: User = Depends(require("instance:reset")), db: Session = Depends(get_db), settings: Settings = Depends(get_settings)) -> None:
    vocab.delete_all(db, settings)
    activity.log(db, user, "instance.reset", "vocabularies", "", settings.activity_retention_days)
    db.commit()


# ── Import ──


@router.post("/vocabularies/uploads", status_code=201)
def new_upload(body: UploadIn, user: User = Depends(require("vocabulary:import")), settings: Settings = Depends(get_settings)) -> dict:
    total = sum(f.size for f in body.files)
    if total > settings.max_vocabulary_gb * 1024**3:
        raise refusal(413, "body_too_large", "The vocabularies are larger than this server accepts.")
    upload = vocab.new_upload(settings, user, [f.model_dump() for f in body.files])
    return {"id": upload.id, "chunkBytes": settings.max_chunk_mb * 1024 * 1024}


@router.put("/vocabularies/uploads/{upload_id}/files/{index}")
async def upload_chunk(upload_id: str, index: int, request: Request, offset: int = Query(ge=0), user: User = Depends(require("vocabulary:import"))) -> dict:
    """A chunk of one file, appended where the last one ended (`offset`, checked)."""
    upload = _upload(upload_id, user)
    if not 0 <= index < len(upload.files):
        raise refusal(404, "not_found", "No such file in this upload.")
    entry = upload.files[index]
    if offset != entry["received"]:
        raise refusal(409, "bad_offset", "This chunk does not follow the last one.", received=entry["received"])
    received = entry["received"]
    with (upload.folder / entry["stored"]).open("ab") as f:
        async for block in request.stream():
            received += len(block)
            if received > entry["size"]:
                raise refusal(413, "body_too_large", "More bytes than the file declared.")
            f.write(block)
    entry["received"] = received
    return {"received": received}


@router.delete("/vocabularies/uploads/{upload_id}", status_code=204)
def drop_upload(upload_id: str, user: User = Depends(require("vocabulary:import"))) -> None:
    _upload(upload_id, user)
    vocab.drop_upload(upload_id)


@router.post("/vocabularies/uploads/{upload_id}/inspect", status_code=202)
def inspect_upload(upload_id: str, user: User = Depends(require("vocabulary:import")), settings: Settings = Depends(get_settings)) -> dict:
    upload = _upload(upload_id, user)
    _complete(upload)
    return vocab.start_job("inspect", user, lambda job: vocab.inspect(upload.paths(), upload.folder, settings)).out()


@router.post("/vocabularies/uploads/{upload_id}/import", status_code=202)
def import_upload(upload_id: str, body: ImportIn, request: Request, user: User = Depends(require("vocabulary:import")), settings: Settings = Depends(get_settings)) -> dict:
    upload = _upload(upload_id, user)
    _complete(upload)
    if any(j.kind == "import" and j.status == "running" for j in vocab.JOBS.values()):
        raise refusal(409, "import_running", "Another import is running on this server.")
    work = vocab.import_work(upload, body.model_dump(), user, settings, request.app.state.sessions)
    return vocab.start_job("import", user, work).out()


@router.get("/vocabularies/jobs/{job_id}")
def get_job(job_id: str, user: User = Depends(require("vocabulary:import"))) -> dict:
    job = vocab.JOBS.get(job_id)
    if not job or job.user_id != user.id:
        raise refusal(404, "not_found", "No such job.")
    return job.out()


@router.delete("/vocabularies/jobs/{job_id}", status_code=204)
def cancel_job(job_id: str, user: User = Depends(require("vocabulary:import"))) -> None:
    """Stops a job between two vocabularies: the one being written stays marked incomplete."""
    job = vocab.JOBS.get(job_id)
    if not job or job.user_id != user.id:
        raise refusal(404, "not_found", "No such job.")
    job.cancel.set()
