"""A session handed to the site: its tokens and the account."""

from __future__ import annotations

from app.config import Settings
from app.models import User
from app.schemas import user_out
from app.security import make_token, password_stamp


def session_for(settings: Settings, user: User) -> dict:
    stamp = password_stamp(user.password_changed_at)
    return {
        "access_token": make_token(settings, "access", user.id, stamp),
        "refresh_token": make_token(settings, "refresh", user.id, stamp),
        "token_type": "bearer",
        "user": user_out(user),
    }
