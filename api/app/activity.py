"""Writing to the activity log, and keeping it to its retention."""

from __future__ import annotations

import random
from datetime import timedelta

from sqlalchemy import delete
from sqlalchemy.orm import Session

from app.models import Activity, User, now


def log(db: Session, user: User | None, action: str, target_kind: str = "", target_id: str = "", retention_days: int = 365, **detail) -> None:
    db.add(Activity(user_id=user.id if user else None, username=user.username if user else "", action=action, target_kind=target_kind, target_id=str(target_id), detail=detail))
    # Now and then, what is past its retention goes: no job to run beside the server.
    if random.random() < 0.02:
        db.execute(delete(Activity).where(Activity.at < now() - timedelta(days=retention_days)))
