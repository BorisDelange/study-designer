"""Signing in, the session's renewal, the account's own profile, password and API keys."""

from __future__ import annotations

from fastapi import APIRouter, Depends, Request
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app import activity, trusted_header
from app.config import Settings
from app.db import get_db
from app.deps import current_user, get_settings, refusal
from app.models import ApiKey, User, now
from app.schemas import Credentials, NewApiKey, PasswordChange, Refresh, clean_profile, user_out
from app.security import hash_password, new_api_key, password_policy_error, password_stamp, read_token, verify_password
from app.sessions import session_for

router = APIRouter(prefix="/auth", tags=["auth"])


def _bad_credentials():
    return refusal(401, "invalid_credentials", "Wrong username or password.")


@router.post("/login")
def login(body: Credentials, db: Session = Depends(get_db), settings: Settings = Depends(get_settings)) -> dict:
    user = db.scalar(select(User).where(func.lower(User.username) == body.username.strip().lower()))
    ok = verify_password(body.password, user.password_hash if user else None)
    if not user or not ok or not user.active:
        raise _bad_credentials()
    activity.log(db, user, "auth.login", retention_days=settings.activity_retention_days)
    db.commit()
    return session_for(settings, user)


@router.post("/trusted")
def trusted(request: Request, db: Session = Depends(get_db), settings: Settings = Depends(get_settings)) -> dict:
    """A session for the account the front proxy vouches for (SSO)."""
    name = trusted_header.username(settings, request.headers, request.client.host if request.client else None)
    if not name:
        raise refusal(401, "not_trusted", "No trusted sign-in for this request.")
    user = db.scalar(select(User).where(func.lower(User.username) == name.lower()))
    if not user or not user.active:
        raise refusal(403, "no_account", "No active account has this name: ask the admin to create it.", username=name)
    activity.log(db, user, "auth.login", via="trusted-header", retention_days=settings.activity_retention_days)
    db.commit()
    return session_for(settings, user)


@router.post("/refresh")
def refresh(body: Refresh, db: Session = Depends(get_db), settings: Settings = Depends(get_settings)) -> dict:
    claims = read_token(settings, body.refresh_token, "refresh")
    user = db.get(User, int(claims["sub"])) if claims else None
    if not claims or not user or not user.active or claims.get("pwd") != password_stamp(user.password_changed_at):
        raise refusal(401, "session_expired", "The session has ended: sign in again.")
    return session_for(settings, user)


@router.get("/me")
def me(user: User = Depends(current_user)) -> dict:
    return user_out(user)


@router.put("/me/profile")
def put_profile(body: dict, user: User = Depends(current_user), db: Session = Depends(get_db)) -> dict:
    user.profile = clean_profile(body)
    db.commit()
    return user_out(user)


@router.post("/me/password")
def change_password(body: PasswordChange, user: User = Depends(current_user), db: Session = Depends(get_db), settings: Settings = Depends(get_settings)) -> dict:
    if user.password_hash is not None and not verify_password(body.current_password, user.password_hash):
        raise refusal(403, "invalid_credentials", "The current password is wrong.")
    problem = password_policy_error(body.new_password, user.username, settings.password_min_length, current=body.current_password if user.password_hash else None)
    if problem:
        raise refusal(422, **problem)
    user.password_hash = hash_password(body.new_password)
    user.password_changed_at = now()
    activity.log(db, user, "auth.password", retention_days=settings.activity_retention_days)
    db.commit()
    # The other sessions end; this one goes on with new tokens.
    return session_for(settings, user)


def _key_out(k: ApiKey) -> dict:
    return {"id": k.id, "name": k.name, "prefix": k.prefix, "createdAt": k.created_at.isoformat(), "lastUsedAt": k.last_used_at.isoformat() if k.last_used_at else None}


@router.get("/me/api-keys")
def list_keys(user: User = Depends(current_user), db: Session = Depends(get_db)) -> list[dict]:
    return [_key_out(k) for k in db.scalars(select(ApiKey).where(ApiKey.user_id == user.id).order_by(ApiKey.id))]


@router.post("/me/api-keys")
def create_key(body: NewApiKey, user: User = Depends(current_user), db: Session = Depends(get_db), settings: Settings = Depends(get_settings)) -> dict:
    key, prefix, digest = new_api_key()
    row = ApiKey(user_id=user.id, name=body.name.strip(), prefix=prefix, key_hash=digest)
    db.add(row)
    activity.log(db, user, "auth.api_key.create", "api_key", body.name, retention_days=settings.activity_retention_days)
    db.commit()
    return {**_key_out(row), "key": key}


@router.delete("/me/api-keys/{key_id}", status_code=204)
def delete_key(key_id: int, user: User = Depends(current_user), db: Session = Depends(get_db)) -> None:
    row = db.get(ApiKey, key_id)
    if not row or row.user_id != user.id:
        raise refusal(404, "not_found", "No such key.")
    db.delete(row)
    db.commit()
