"""Sign-in by a header the front proxy sets (an SPE's SSO, `SD_TRUSTED_HEADER`).

The proxy has authenticated the person and says who they are. That is believed only for a request
that came through it: from one of `SD_TRUSTED_PROXIES` and carrying the secret only the proxy holds
(`SD_TRUSTED_PROXY_SECRET`, in X-SD-Proxy-Secret). The name must be an existing, active account:
none is created here.
"""

from __future__ import annotations

import hmac
import ipaddress

from app.config import Settings

SECRET_HEADER = "X-SD-Proxy-Secret"
MIN_SECRET_LENGTH = 32


def configuration_error(settings: Settings) -> str | None:
    if not settings.trusted_header.strip():
        return None
    if not settings.trusted_proxies.strip():
        return "SD_TRUSTED_HEADER is set without SD_TRUSTED_PROXIES."
    if len(settings.trusted_proxy_secret.strip()) < MIN_SECRET_LENGTH:
        return f"SD_TRUSTED_HEADER needs an SD_TRUSTED_PROXY_SECRET of at least {MIN_SECRET_LENGTH} characters."
    return None


def enabled(settings: Settings) -> bool:
    return bool(settings.trusted_header.strip()) and configuration_error(settings) is None


def _from_proxy(settings: Settings, peer: str | None) -> bool:
    try:
        ip = ipaddress.ip_address(peer or "")
    except ValueError:
        return False
    for entry in settings.trusted_proxies.split(","):
        try:
            if entry.strip() and ip in ipaddress.ip_network(entry.strip(), strict=False):
                return True
        except ValueError:
            continue
    return False


def username(settings: Settings, headers, peer: str | None) -> str | None:
    """The account the proxy vouches for, or None."""
    if not enabled(settings) or not _from_proxy(settings, peer):
        return None
    sent = (headers.get(SECRET_HEADER) or "").strip().encode()
    if not hmac.compare_digest(sent, settings.trusted_proxy_secret.strip().encode()):
        return None
    value = (headers.get(settings.trusted_header.strip()) or "").strip()
    return value or None
