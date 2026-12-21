"""The first run: while the instance has no account, whoever reaches it creates its admin
(with `SD_SETUP_TOKEN` when one is set)."""

from __future__ import annotations

import hmac

from fastapi import APIRouter, Depends
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app import activity, trusted_header
from app.config import Settings
from app.db import get_db
from app.deps import get_settings, refusal
from app.models import User, now
from app.schemas import Initialize, clean_profile
from app.security import hash_password, password_policy_error
from app.sessions import session_for

router = APIRouter(prefix="/setup", tags=["setup"])


def initialized(db: Session) -> bool:
    return (db.scalar(select(func.count()).select_from(User)) or 0) > 0


@router.get("/status")
def status(db: Session = Depends(get_db), settings: Settings = Depends(get_settings)) -> dict:
    return {
        "initialized": initialized(db),
        "setupTokenRequired": bool(settings.setup_token),
        "trustedHeader": trusted_header.enabled(settings),
        "passwordMinLength": settings.password_min_length,
    }


@router.post("/initialize")
def initialize(body: Initialize, db: Session = Depends(get_db), settings: Settings = Depends(get_settings)) -> dict:
    if initialized(db):
        raise refusal(409, "already_initialized", "This instance already has its admin.")
    if settings.setup_token and not hmac.compare_digest(body.setup_token.encode(), settings.setup_token.encode()):
        raise refusal(403, "setup_token_invalid", "The setup token is wrong.")
    username = body.username.strip()
    problem = password_policy_error(body.password, username, settings.password_min_length)
    if problem:
        raise refusal(422, **problem)
    user = User(username=username, password_hash=hash_password(body.password), role="admin", profile=clean_profile(body.profile), password_changed_at=now())
    db.add(user)
    db.flush()
    activity.log(db, user, "instance.initialize", retention_days=settings.activity_retention_days)
    db.commit()
    return session_for(settings, user)
