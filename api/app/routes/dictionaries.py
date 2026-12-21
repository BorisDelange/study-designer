"""The instance's data dictionaries: each one's summary (`DataDictionary`), its concept sets
(`StoredConceptSet`) and its units, as the site holds them client-only in IndexedDB.

The site reads a dictionary's repository or ZIP, works out what changed, and sends the dictionary
whole: its summary, every concept set it keeps, its units. Every account reads them;
`vocabulary:import` writes and removes them; `instance:reset` empties them.
"""

from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel, Field
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app import activity
from app.config import Settings
from app.db import get_db
from app.deps import current_user, get_settings, refusal, require
from app.models import Dictionary, DictionaryConceptSet, User, now

router = APIRouter(prefix="/dictionaries", tags=["dictionaries"])


class DictionaryWrite(BaseModel):
    dictionary: dict[str, Any]
    conceptSets: list[dict[str, Any]] = Field(default_factory=list)
    unitConversions: list[Any] = Field(default_factory=list)
    recommendedUnits: list[Any] = Field(default_factory=list)


@router.get("")
def list_dictionaries(_: User = Depends(current_user), db: Session = Depends(get_db)) -> list[dict]:
    rows = db.scalars(select(Dictionary)).all()
    return sorted((r.body for r in rows), key=lambda b: str(b.get("name", "")).lower())


@router.get("/concept-sets")
def list_concept_sets(dictionary: str | None = Query(None), _: User = Depends(current_user), db: Session = Depends(get_db)) -> list[dict]:
    q = select(DictionaryConceptSet)
    if dictionary is not None:
        q = q.where(DictionaryConceptSet.dictionary_id == dictionary)
    return [r.body for r in db.scalars(q)]


@router.put("/{dictionary_id}")
def put_dictionary(dictionary_id: str, body: DictionaryWrite, user: User = Depends(require("vocabulary:import")), db: Session = Depends(get_db), settings: Settings = Depends(get_settings)) -> dict:
    if body.dictionary.get("id") != dictionary_id:
        raise refusal(400, "id_mismatch", "The dictionary's id differs from the address's.")
    ids = [s.get("id") for s in body.conceptSets]
    if any(not isinstance(i, str) or not i for i in ids) or len(set(ids)) != len(ids):
        raise refusal(400, "bad_concept_sets", "Each concept set needs an id of its own.")
    row = db.get(Dictionary, dictionary_id)
    created = row is None
    if row is None:
        row = Dictionary(id=dictionary_id)
        db.add(row)
    row.body = body.dictionary
    row.units = {"unitConversions": body.unitConversions, "recommendedUnits": body.recommendedUnits}
    row.updated_by, row.updated_at = user.id, now()
    db.flush()
    taken = set(db.scalars(select(DictionaryConceptSet.id).where(DictionaryConceptSet.id.in_(ids), DictionaryConceptSet.dictionary_id != dictionary_id)))
    if taken:
        raise refusal(409, "id_taken", "A concept set id belongs to another dictionary.")
    db.execute(delete(DictionaryConceptSet).where(DictionaryConceptSet.dictionary_id == dictionary_id))
    db.add_all(DictionaryConceptSet(id=s["id"], dictionary_id=dictionary_id, body={**s, "dictionaryId": dictionary_id}) for s in body.conceptSets)
    activity.log(db, user, "dictionary.create" if created else "dictionary.update", "dictionary", dictionary_id, settings.activity_retention_days, name=str(body.dictionary.get("name", ""))[:200])
    db.commit()
    return row.body


@router.delete("/{dictionary_id}", status_code=204)
def delete_dictionary(dictionary_id: str, user: User = Depends(require("vocabulary:import")), db: Session = Depends(get_db), settings: Settings = Depends(get_settings)) -> None:
    row = db.get(Dictionary, dictionary_id)
    if not row:
        raise refusal(404, "not_found", "No such dictionary.")
    db.execute(delete(DictionaryConceptSet).where(DictionaryConceptSet.dictionary_id == dictionary_id))
    db.delete(row)
    activity.log(db, user, "dictionary.delete", "dictionary", dictionary_id, settings.activity_retention_days)
    db.commit()


@router.delete("", status_code=204)
def delete_all(user: User = Depends(require("instance:reset")), db: Session = Depends(get_db), settings: Settings = Depends(get_settings)) -> None:
    db.execute(delete(DictionaryConceptSet))
    db.execute(delete(Dictionary))
    activity.log(db, user, "instance.reset", "dictionaries", "", settings.activity_retention_days)
    db.commit()
