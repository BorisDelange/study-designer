"""The server's settings, read from the environment (prefix `SD_`) or an `.env` file.

The data folder (`SD_DATA_DIR`) holds everything the server keeps: the SQLite database
(unless `SD_DATABASE_URL` names another), the files by hash (`_files/`), the vocabularies
(`vocabularies/`) and the secret that signs the sessions (`secret.key`, written on first start
with mode 0600 when `SD_SECRET_KEY` is not set).
"""

from __future__ import annotations

import os
import secrets
from functools import cached_property
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

# The secret the examples (docker/.env.example, the compose files) show: never one to sign with.
EXAMPLE_SECRET = "change-me-to-a-long-random-string"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_prefix="SD_", env_file=".env", extra="ignore")

    data_dir: Path = Path("./data")
    # Empty: SQLite in the data folder. Otherwise e.g. postgresql+psycopg://user:pass@host/db.
    database_url: str = ""
    secret_key: str = ""
    # The site's origins allowed to call the API from another origin, comma separated. Empty when
    # the site and the API share one (nginx in front of both, the usual deployment). `*` is refused.
    cors_origins: str = ""

    access_token_minutes: int = 30
    refresh_token_days: int = 14
    password_min_length: int = 10
    # When set, the first-run wizard asks for it, so that whoever reaches a new instance first
    # cannot make themselves its admin.
    setup_token: str = ""

    # Sign-in by a header the front proxy sets (an SPE's SSO): the header, the proxies' networks,
    # and the secret the proxy sends beside it (X-SD-Proxy-Secret).
    trusted_header: str = ""
    trusted_proxies: str = ""
    trusted_proxy_secret: str = ""

    # Bounds on a request's body, checked before it is read: the default, the account routes',
    # a file's, and a vocabulary upload chunk's.
    max_body_mb: int = 20
    auth_body_kb: int = 1024
    max_file_mb: int = 100
    max_chunk_mb: int = 64
    # A vocabulary release, uncompressed (an ATHENA release with CPT-4 and SNOMED is ~6 GB).
    max_vocabulary_gb: int = 20

    activity_retention_days: int = 365
    # Serve the built site from this folder (dist/) beside the API: for the journeys and a
    # single-container deployment. Empty in the usual one, where nginx serves the site.
    static_dir: str = ""
    # With SD_STATIC_DIR, the path the site was built under (BASE_PATH), the API under it too.
    # Behind nginx, which takes the base off, leave it empty.
    base_path: str = ""
    # The site's version, shown by /health beside the server's (the image sets it).
    site_version: str = ""

    @cached_property
    def resolved_database_url(self) -> str:
        if self.database_url:
            return self.database_url
        return f"sqlite:///{(self.data_dir / 'study-designer.db').resolve()}"

    @cached_property
    def signing_key(self) -> str:
        """The key the sessions are signed with: SD_SECRET_KEY, or the data folder's secret.key."""
        if self.secret_key:
            return self.secret_key
        path = self.data_dir / "secret.key"
        if path.exists():
            return path.read_text().strip()
        self.data_dir.mkdir(parents=True, exist_ok=True)
        key = secrets.token_urlsafe(48)
        fd = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
        with os.fdopen(fd, "w") as f:
            f.write(key)
        return key

    @property
    def cors_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]

    def problems(self) -> list[str]:
        """What forbids starting with these settings."""
        out = []
        if self.secret_key.strip() == EXAMPLE_SECRET:
            out.append("SD_SECRET_KEY is the example's: set a long random one, or leave it empty for a generated one.")
        elif self.secret_key and len(self.secret_key) < 32:
            out.append("SD_SECRET_KEY must be at least 32 characters.")
        if "*" in self.cors_list:
            out.append("SD_CORS_ORIGINS may not be '*': name the site's origins.")
        return out
