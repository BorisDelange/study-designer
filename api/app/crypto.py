"""Sealing the secrets the server keeps (the git tokens): AES-256-GCM, with what the secret
belongs to as associated data, so that a sealed value copied to another row does not open.

A sealed value is `v1.<base64url of nonce + ciphertext>`. It is opened with the current key, then
with the old ones (`SD_ENCRYPTION_OLD_KEYS`), so that a key can be changed: seal again what an old
key opened (the flag `open_sealed` returns).
"""

from __future__ import annotations

import base64
import os

from cryptography.exceptions import InvalidTag
from cryptography.hazmat.primitives.ciphers.aead import AESGCM

PREFIX = "v1."


def seal(keys: list[bytes], plaintext: str, context: str) -> str:
    nonce = os.urandom(12)
    data = AESGCM(keys[0]).encrypt(nonce, plaintext.encode(), context.encode())
    return PREFIX + base64.urlsafe_b64encode(nonce + data).decode()


def open_sealed(keys: list[bytes], sealed: str, context: str) -> tuple[str, bool] | None:
    """The plaintext, and whether it was sealed with an old key; None when no key opens it."""
    if not sealed.startswith(PREFIX):
        return None
    try:
        raw = base64.urlsafe_b64decode(sealed[len(PREFIX):])
    except ValueError:
        return None
    nonce, data = raw[:12], raw[12:]
    for i, key in enumerate(keys):
        try:
            return AESGCM(key).decrypt(nonce, data, context.encode()).decode(), i > 0
        except InvalidTag:
            continue
    return None
