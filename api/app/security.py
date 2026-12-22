"""Passwords, session tokens and API keys.

Passwords are hashed with bcrypt, and a sign-in for an unknown account costs as much as a wrong
password, so that the time a refusal takes does not tell which accounts exist. A session is a pair
of JWTs (access, refresh) carrying the password's stamp: a password change ends every session
issued before it. API keys (`sdk_…`) are kept as their SHA-256.
"""

from __future__ import annotations

import hashlib
import secrets
from datetime import UTC, datetime, timedelta
from functools import cache

import bcrypt
import jwt

from app.config import Settings

PASSWORD_MAX_BYTES = 72  # bcrypt reads no further

# The most common passwords of the public breach lists, refused whatever the length rule.
COMMON_PASSWORDS = frozenset(
    ["123456", "123456789", "12345678", "password", "qwerty123", "qwerty1", "111111", "12345", "1234567", "1234567890", "000000", "password1", "password123", "passw0rd", "azerty", "azerty123", "motdepasse", "motdepasse123", "soleil", "bonjour", "iloveyou", "admin", "admin123", "administrator", "welcome", "welcome1", "letmein", "abc123", "qwerty", "qwertyuiop", "123123", "654321", "666666", "987654321", "121212", "dragon", "monkey", "football", "baseball", "sunshine", "princess", "changeme", "changeme123", "secret", "secret123", "test", "test123", "test1234", "user", "user123", "root", "toor", "default", "1q2w3e4r", "1qaz2wsx", "zaq12wsx", "qazwsx", "superman", "batman", "trustno1", "master", "shadow", "michael", "jennifer", "studydesigner", "study-designer", "linkr", "linkr123", "interhop", "hopital", "hospital"]
)


def password_policy_error(password: str, username: str, min_length: int, current: str | None = None) -> dict | None:
    """Why `password` may not be set for `username` (the detail of a 422, its `code` translated by
    the site), or None when it may. `current`: the password it replaces, when the user typed it."""
    if len(password) < min_length:
        return {"code": "password_too_short", "minLength": min_length, "message": f"At least {min_length} characters."}
    if len(password.encode()) > PASSWORD_MAX_BYTES:
        return {"code": "password_too_long", "maxBytes": PASSWORD_MAX_BYTES, "message": "At most 72 bytes."}
    if password.strip().lower() == username.strip().lower():
        return {"code": "password_is_username", "message": "The password may not be the username."}
    if current is not None and password == current:
        return {"code": "password_same_as_current", "message": "The new password must differ from the current one."}
    if password.lower() in COMMON_PASSWORDS:
        return {"code": "password_common", "message": "This password is among the most common ones."}
    return None


def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode(), bcrypt.gensalt()).decode()


@cache
def _decoy_hash() -> bytes:
    return bcrypt.hashpw(b"no account has this password", bcrypt.gensalt())


def verify_password(password: str, hashed: str | None) -> bool:
    data = password.encode()[:PASSWORD_MAX_BYTES]
    if not hashed:
        bcrypt.checkpw(data, _decoy_hash())
        return False
    try:
        return bcrypt.checkpw(data, hashed.encode())
    except ValueError:
        return False


def password_stamp(changed: datetime | None) -> int:
    if changed is None:
        return 0
    if changed.tzinfo is None:
        changed = changed.replace(tzinfo=UTC)
    return int(changed.timestamp() * 1_000_000)


def make_token(settings: Settings, kind: str, user_id: int, stamp: int) -> str:
    now = datetime.now(UTC)
    life = timedelta(minutes=settings.access_token_minutes) if kind == "access" else timedelta(days=settings.refresh_token_days)
    payload = {"sub": str(user_id), "type": kind, "pwd": stamp, "iat": now, "exp": now + life, "jti": secrets.token_hex(8)}
    return jwt.encode(payload, settings.signing_key, algorithm="HS256")


def read_token(settings: Settings, token: str, kind: str) -> dict | None:
    """The token's claims when it is valid and of that kind, else None."""
    try:
        payload = jwt.decode(token, settings.signing_key, algorithms=["HS256"])
    except jwt.PyJWTError:
        return None
    return payload if payload.get("type") == kind else None


API_KEY_PREFIX = "sdk_"


def new_api_key() -> tuple[str, str, str]:
    """A new key: (the key, shown once; its prefix, shown in lists; its hash, stored)."""
    key = API_KEY_PREFIX + secrets.token_urlsafe(32)
    return key, key[:10], hash_api_key(key)


def hash_api_key(key: str) -> str:
    return hashlib.sha256(key.encode()).hexdigest()
