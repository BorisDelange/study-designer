"""Who is calling: a session's access token or an API key, both sent as `Authorization: Bearer`."""

from __future__ import annotations

from collections.abc import Callable

from fastapi import Depends, HTTPException, Request
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import Settings
from app.db import get_db
from app.models import ApiKey, User, now
from app.permissions import allows
from app.security import API_KEY_PREFIX, hash_api_key, password_stamp, read_token


def get_settings(request: Request) -> Settings:
    return request.app.state.settings


def refusal(status: int, code: str, message: str, **extra) -> HTTPException:
    """An error the site translates by its `code`."""
    return HTTPException(status_code=status, detail={"code": code, "message": message, **extra})


def unauthenticated() -> HTTPException:
    e = refusal(401, "not_authenticated", "Sign in first.")
    e.headers = {"WWW-Authenticate": "Bearer"}
    return e


def current_user(request: Request, db: Session = Depends(get_db), settings: Settings = Depends(get_settings)) -> User:
    header = request.headers.get("authorization") or ""
    scheme, _, token = header.partition(" ")
    if scheme.lower() != "bearer" or not token:
        raise unauthenticated()
    if token.startswith(API_KEY_PREFIX):
        key = db.scalar(select(ApiKey).where(ApiKey.key_hash == hash_api_key(token)))
        user = db.get(User, key.user_id) if key else None
        if not key or not user or not user.active:
            raise unauthenticated()
        key.last_used_at = now()
        db.commit()
        return user
    claims = read_token(settings, token, "access")
    user = db.get(User, int(claims["sub"])) if claims else None
    if not claims or not user or not user.active or claims.get("pwd") != password_stamp(user.password_changed_at):
        raise unauthenticated()
    return user


def require(permission: str) -> Callable[[User], User]:
    def check(user: User = Depends(current_user)) -> User:
        if not allows(user.role, permission):
            raise refusal(403, "forbidden", "Your role does not allow this.", permission=permission)
        return user

    return check
