"""The accounts, managed by the admin; the roles in code; the activity log."""

from __future__ import annotations

from fastapi import APIRouter, Depends, Query
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app import activity
from app.config import Settings
from app.db import get_db
from app.deps import current_user, get_settings, refusal, require
from app.models import Activity, User, now
from app.permissions import PERMISSIONS, ROLE_ORDER, ROLES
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
    if body.role not in ROLES:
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
        if body.role not in ROLES:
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


@router.get("/roles")
def roles(_: User = Depends(current_user)) -> dict:
    return {"roles": [{"id": r, "permissions": sorted(ROLES[r])} for r in ROLE_ORDER], "permissions": PERMISSIONS}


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
