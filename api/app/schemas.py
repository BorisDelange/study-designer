"""What the routes read and answer, beyond the documents (which they pass through as JSON)."""

from __future__ import annotations

from pydantic import BaseModel, Field

from app.models import User
from app.permissions import DEFAULT_ROLE, permissions_of

PROFILE_FIELDS = ("firstName", "lastName", "email", "affiliation", "profession", "orcid")


def clean_profile(raw: object) -> dict:
    """A profile as the site's `parseProfile` reads it: its known fields, each a trimmed string."""
    src = raw if isinstance(raw, dict) else {}
    return {k: (src.get(k) or "").strip()[:500] if isinstance(src.get(k), str) else "" for k in PROFILE_FIELDS}


def display_name(user: User) -> str:
    p = user.profile or {}
    name = f"{p.get('firstName', '')} {p.get('lastName', '')}".strip()
    return name or user.username


def user_out(user: User) -> dict:
    return {
        "id": user.id,
        "username": user.username,
        "role": user.role,
        "permissions": sorted(permissions_of(user)),
        "active": user.active,
        "profile": clean_profile(user.profile),
        "displayName": display_name(user),
        "hasPassword": user.password_hash is not None,
        "createdAt": user.created_at.isoformat() if user.created_at else None,
    }


class Credentials(BaseModel):
    username: str = Field(min_length=1, max_length=150)
    password: str = Field(min_length=1, max_length=500)


class Initialize(Credentials):
    profile: dict = Field(default_factory=dict)
    setup_token: str = ""


class Refresh(BaseModel):
    refresh_token: str


class PasswordChange(BaseModel):
    current_password: str = ""
    new_password: str = Field(max_length=500)


class NewUser(Credentials):
    role: str = DEFAULT_ROLE
    profile: dict = Field(default_factory=dict)


class UserPatch(BaseModel):
    role: str | None = None
    active: bool | None = None
    profile: dict | None = None


class NewPassword(BaseModel):
    password: str = Field(max_length=500)


class NewApiKey(BaseModel):
    name: str = Field(min_length=1, max_length=200)
