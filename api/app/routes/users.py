"""The accounts and the roles, managed by the admin (`user:manage`); the activity log."""

from __future__ import annotations

import re
import unicodedata

from fastapi import APIRouter, Depends, Query, Response
from pydantic import BaseModel, Field
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app import activity
from app.config import Settings
from app.db import get_db
from app.deps import current_user, get_settings, refusal, require
from app.models import Activity, Role, User, now
from app.permissions import ADMIN_ROLE, PERMISSIONS
from app.schemas import NewPassword, NewUser, UserPatch, clean_profile, display_name, user_out
from app.security import hash_password, password_policy_error

router = APIRouter(tags=["users"])


@router.get("/users")
def list_users(_: User = Depends(current_user), db: Session = Depends(get_db)) -> list[dict]:
    """Every account: for the admin's *Users* tab, and for choosing a protocol's members."""
    return [user_out(u) for u in db.scalars(select(User).order_by(func.lower(User.username)))]


@router.post("/users", status_code=201)
def create_user(body: NewUser, admin: User = Depends(require("user:manage")), db: Session = Depends(get_db), settings: Settings = Depends(get_settings)) -> dict:
    username = body.username.strip()
    if not db.get(Role, body.role):
        raise refusal(422, "unknown_role", "No such role.")
    if db.scalar(select(User).where(func.lower(User.username) == username.lower())):
        raise refusal(409, "username_taken", "An account already has this name.")
    problem = password_policy_error(body.password, username, settings.password_min_length)
    if problem:
        raise refusal(422, **problem)
    user = User(username=username, password_hash=hash_password(body.password), role=body.role, profile=clean_profile(body.profile), password_changed_at=now())
    db.add(user)
    db.flush()
    activity.log(db, admin, "user.create", "user", user.username, role=user.role, retention_days=settings.activity_retention_days)
    db.commit()
    return user_out(user)


def _other_active_admins(db: Session, user: User) -> int:
    return db.scalar(select(func.count()).select_from(User).where(User.role == "admin", User.active.is_(True), User.id != user.id)) or 0


@router.patch("/users/{user_id}")
def update_user(user_id: int, body: UserPatch, admin: User = Depends(require("user:manage")), db: Session = Depends(get_db), settings: Settings = Depends(get_settings)) -> dict:
    user = db.get(User, user_id)
    if not user:
        raise refusal(404, "not_found", "No such account.")
    losing_admin = (body.role is not None and body.role != "admin") or body.active is False
    if user.role == "admin" and losing_admin and _other_active_admins(db, user) == 0:
        raise refusal(409, "last_admin", "The instance must keep an active admin.")
    if body.role is not None:
        if not db.get(Role, body.role):
            raise refusal(422, "unknown_role", "No such role.")
        user.role = body.role
    if body.active is not None:
        user.active = body.active
        if not body.active:
            # Its sessions end now.
            user.password_changed_at = now()
    if body.profile is not None:
        user.profile = clean_profile(body.profile)
    activity.log(db, admin, "user.update", "user", user.username, **body.model_dump(exclude_none=True, exclude={"profile"}), retention_days=settings.activity_retention_days)
    db.commit()
    return user_out(user)


@router.post("/users/{user_id}/password")
def reset_password(user_id: int, body: NewPassword, admin: User = Depends(require("user:manage")), db: Session = Depends(get_db), settings: Settings = Depends(get_settings)) -> dict:
    user = db.get(User, user_id)
    if not user:
        raise refusal(404, "not_found", "No such account.")
    problem = password_policy_error(body.password, user.username, settings.password_min_length)
    if problem:
        raise refusal(422, **problem)
    user.password_hash = hash_password(body.password)
    user.password_changed_at = now()
    activity.log(db, admin, "user.password", "user", user.username, retention_days=settings.activity_retention_days)
    db.commit()
    return user_out(user)


# ── Roles ──

MAX_LABEL = 100
MAX_DESCRIPTION = 500


class RoleText(BaseModel):
    fr: str = Field("", max_length=MAX_DESCRIPTION)
    en: str = Field("", max_length=MAX_DESCRIPTION)


class NewRole(BaseModel):
    label: RoleText
    description: RoleText = Field(default_factory=RoleText)
    permissions: list[str] = Field(default_factory=list, max_length=len(PERMISSIONS))


class RolePatch(BaseModel):
    label: RoleText | None = None
    description: RoleText | None = None
    permissions: list[str] | None = Field(None, max_length=len(PERMISSIONS))


def role_out(role: Role, users: int) -> dict:
    admin = role.id == ADMIN_ROLE
    return {
        "id": role.id,
        "label": role.label or {},
        "description": role.description or {},
        "system": role.system,
        # The admin's: every permission, whatever is stored; not to be changed.
        "permissions": list(PERMISSIONS) if admin else [p for p in PERMISSIONS if p in (role.permissions or [])],
        "editable": not admin,
        "users": users,
    }


def _text(t: RoleText, limit: int) -> dict:
    return {"fr": t.fr.strip()[:limit], "en": t.en.strip()[:limit]}


def _permissions(wanted: list[str]) -> list[str]:
    unknown = [p for p in wanted if p not in PERMISSIONS]
    if unknown:
        raise refusal(422, "unknown_permission", "No such permission.", permissions=unknown)
    return [p for p in PERMISSIONS if p in wanted]


def _role_id(label: dict, taken: set[str]) -> str:
    """The role's id, from its English name, else its French one: ASCII, lower case, dashes."""
    text = unicodedata.normalize("NFKD", label.get("en") or label.get("fr") or "").encode("ascii", "ignore").decode()
    base = re.sub(r"[^a-z0-9]+", "-", text.lower()).strip("-")[:40] or "role"
    rid, n = base, 2
    while rid in taken:
        rid, n = f"{base}-{n}", n + 1
    return rid


def _users_by_role(db: Session) -> dict[str, int]:
    return dict(db.execute(select(User.role, func.count()).group_by(User.role)).all())  # type: ignore[arg-type]


def _role(db: Session, role_id: str) -> Role:
    role = db.get(Role, role_id)
    if not role:
        raise refusal(404, "not_found", "No such role.")
    return role


@router.get("/roles")
def roles(_: User = Depends(current_user), db: Session = Depends(get_db)) -> dict:
    """The roles in their order, with what each allows and how many accounts hold it; the catalogue."""
    counts = _users_by_role(db)
    rows = db.scalars(select(Role).order_by(Role.position, Role.created_at))
    return {"roles": [role_out(r, counts.get(r.id, 0)) for r in rows], "permissions": PERMISSIONS}


@router.post("/roles", status_code=201)
def create_role(body: NewRole, admin: User = Depends(require("user:manage")), db: Session = Depends(get_db), settings: Settings = Depends(get_settings)) -> dict:
    label = _text(body.label, MAX_LABEL)
    if not label["fr"] and not label["en"]:
        raise refusal(422, "label_required", "A role needs a name.")
    taken = set(db.scalars(select(Role.id)))
    last = db.scalar(select(func.max(Role.position))) or 0
    role = Role(id=_role_id(label, taken), label=label, description=_text(body.description, MAX_DESCRIPTION), system=False, permissions=_permissions(body.permissions), position=last + 1)
    db.add(role)
    activity.log(db, admin, "role.create", "role", role.id, permissions=role.permissions, retention_days=settings.activity_retention_days)
    db.commit()
    return role_out(role, 0)


@router.patch("/roles/{role_id}")
def update_role(role_id: str, body: RolePatch, admin: User = Depends(require("user:manage")), db: Session = Depends(get_db), settings: Settings = Depends(get_settings)) -> dict:
    role = _role(db, role_id)
    if role.id == ADMIN_ROLE:
        # Neither its permissions (all of them) nor its name nor its description.
        raise refusal(409, "admin_role", "The admin's role holds every permission and is not edited.")
    if body.permissions is not None:
        role.permissions = _permissions(body.permissions)
    if body.label is not None:
        label = _text(body.label, MAX_LABEL)
        if not label["fr"] and not label["en"]:
            raise refusal(422, "label_required", "A role needs a name.")
        role.label = label
    if body.description is not None:
        role.description = _text(body.description, MAX_DESCRIPTION)
    activity.log(db, admin, "role.update", "role", role.id, **body.model_dump(exclude_none=True, exclude={"label", "description"}), retention_days=settings.activity_retention_days)
    db.commit()
    return role_out(role, _users_by_role(db).get(role.id, 0))


@router.delete("/roles/{role_id}", status_code=204)
def delete_role(role_id: str, admin: User = Depends(require("user:manage")), db: Session = Depends(get_db), settings: Settings = Depends(get_settings)) -> Response:
    role = _role(db, role_id)
    if role.system:
        raise refusal(409, "system_role", "The roles the instance starts with stay.")
    held = _users_by_role(db).get(role.id, 0)
    if held:
        raise refusal(409, "role_in_use", "Accounts hold this role: give them another first.", count=held)
    db.delete(role)
    activity.log(db, admin, "role.delete", "role", role.id, retention_days=settings.activity_retention_days)
    db.commit()
    return Response(status_code=204)


@router.get("/activity")
def read_activity(
    _: User = Depends(require("activity:read")),
    db: Session = Depends(get_db),
    limit: int = Query(100, ge=1, le=500),
    before: int | None = None,
) -> list[dict]:
    q = select(Activity).order_by(Activity.id.desc()).limit(limit)
    if before:
        q = q.where(Activity.id < before)
    return [
        {"id": a.id, "at": a.at.isoformat(), "username": a.username, "action": a.action, "targetKind": a.target_kind, "targetId": a.target_id, "detail": a.detail}
        for a in db.scalars(q)
    ]


__all__ = ["display_name", "router"]
