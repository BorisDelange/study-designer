"""The tables. Each is described where it is declared; the migrations in alembic/versions follow them."""

from __future__ import annotations

from datetime import UTC, datetime

from sqlalchemy import JSON, Boolean, DateTime, ForeignKey, Integer, String
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db import Base


def now() -> datetime:
    return datetime.now(UTC)


class Role(Base):
    """A role: the permissions of the catalogue in code (permissions.py) it holds, its name and its
    description in French and English. A system role (the five the instance starts with) is never
    removed; the admin's holds every permission whatever is stored."""

    __tablename__ = "roles"

    id: Mapped[str] = mapped_column(String(50), primary_key=True)
    label: Mapped[dict] = mapped_column(JSON, default=dict)
    description: Mapped[dict] = mapped_column(JSON, default=dict)
    system: Mapped[bool] = mapped_column(Boolean, default=False)
    permissions: Mapped[list] = mapped_column(JSON, default=list)
    position: Mapped[int] = mapped_column(Integer, default=0)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)


class User(Base):
    """An account. `role` is one of the roles (`roles`, permissions.py); `profile` is what the
    browser's profile holds client-only (first and last name, email, affiliation, profession,
    ORCID), which the authoring of what they create copies."""

    __tablename__ = "users"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    username: Mapped[str] = mapped_column(String(150), unique=True, index=True)
    # None for an account that signs in only through the trusted header.
    password_hash: Mapped[str | None] = mapped_column(String(100), nullable=True)
    role: Mapped[str] = mapped_column(String(30), default="investigator")
    active: Mapped[bool] = mapped_column(Boolean, default=True)
    profile: Mapped[dict] = mapped_column(JSON, default=dict)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)
    # Sessions issued before it are refused: a password change signs out everywhere.
    password_changed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    # The role's row, read through `role` (no foreign key: an account keeps its role's id if the
    # role is gone, and then holds no permission).
    role_def: Mapped[Role | None] = relationship(Role, primaryjoin="foreign(User.role) == Role.id", viewonly=True, lazy="select")


class ApiKey(Base):
    """A key a script signs in with (`sdk_…`), stored as its SHA-256: shown once, when made."""

    __tablename__ = "api_keys"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    name: Mapped[str] = mapped_column(String(200))
    prefix: Mapped[str] = mapped_column(String(16))
    key_hash: Mapped[str] = mapped_column(String(64), unique=True, index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)
    last_used_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class Activity(Base):
    """The activity log: who signed in, created, changed, shared or deleted what. Read by the admin,
    kept `SD_ACTIVITY_RETENTION_DAYS` days. No patient data passes here, so no hash chain."""

    __tablename__ = "activity"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now, index=True)
    user_id: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    username: Mapped[str] = mapped_column(String(150), default="")
    action: Mapped[str] = mapped_column(String(60))
    target_kind: Mapped[str] = mapped_column(String(40), default="")
    target_id: Mapped[str] = mapped_column(String(200), default="")
    detail: Mapped[dict] = mapped_column(JSON, default=dict)


class Protocol(Base):
    """A protocol: its document (`body`, the protocol as the site holds it; the server reads only its
    status, for the statuses reserved to the research team) and the
    envelope the server needs: its ids, its format version, its revision, who made and changed it,
    and who reads it (`visibility`: its members, or every account of the instance).

    `facets`: what the statistics count (status, template, badges, typed fields, indicators), worked
    out by the page from the document at each write (`portfolio-facets.ts`) and kept as sent: the
    server never reads the template logic. None until a page sends them."""

    __tablename__ = "protocols"

    id: Mapped[str] = mapped_column(String(100), primary_key=True)
    lineage_id: Mapped[str] = mapped_column(String(100), index=True)
    name: Mapped[str] = mapped_column(String(500), default="")
    format_version: Mapped[int] = mapped_column(Integer, default=0)
    # Bumped by every write: a write based on an older one is refused (409), for the site to merge.
    revision: Mapped[int] = mapped_column(Integer, default=1)
    body: Mapped[dict] = mapped_column(JSON)
    facets: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    visibility: Mapped[str] = mapped_column(String(20), default="members")
    created_by: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)
    updated_by: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)


class ProtocolMember(Base):
    """A protocol's member: their role in it (owner, editor or viewer: what they may do) and their
    functions in the project (the ids of the instance's `member-functions`: referent, sponsor…)."""

    __tablename__ = "protocol_members"

    protocol_id: Mapped[str] = mapped_column(ForeignKey("protocols.id", ondelete="CASCADE"), primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), primary_key=True, index=True)
    role: Mapped[str] = mapped_column(String(20), default="editor")
    functions: Mapped[list] = mapped_column(JSON, default=list, server_default="[]")


class Presence(Base):
    """Who has a protocol open, as of their last poll (a heartbeat, every 10 s)."""

    __tablename__ = "presence"

    protocol_id: Mapped[str] = mapped_column(ForeignKey("protocols.id", ondelete="CASCADE"), primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)
    seen_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)


class Library(Base):
    """One kind of the instance's libraries (the people, the templates, the data models…) or of its
    settings (its summary, its organisation, its catalogs): the document the browser stores under
    that kind client-only, whole, with a revision as a protocol has."""

    __tablename__ = "libraries"

    kind: Mapped[str] = mapped_column(String(60), primary_key=True)
    revision: Mapped[int] = mapped_column(Integer, default=1)
    body: Mapped[dict | list | None] = mapped_column(JSON, nullable=True)
    updated_by: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)


class StoredFile(Base):
    """A file's details; its bytes are in the data folder, under `_files/<sha256>` (shared by the
    files with the same bytes). `scope` says what it belongs to: a protocol's or a cost table's
    attachment (`attachment`), a template's Word file (`word-template`, its details in `meta`)."""

    __tablename__ = "files"

    id: Mapped[str] = mapped_column(String(100), primary_key=True)
    sha256: Mapped[str] = mapped_column(String(64), index=True)
    size: Mapped[int] = mapped_column(Integer)
    content_type: Mapped[str] = mapped_column(String(200), default="application/octet-stream")
    scope: Mapped[str] = mapped_column(String(30), default="attachment", index=True)
    meta: Mapped[dict] = mapped_column(JSON, default=dict)
    created_by: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)


class Vocabulary(Base):
    """An OHDSI vocabulary imported for the instance: its summary, as the site's library lists it
    (`LibraryVocabulary`). Its concepts are not in this database but in a Parquet file of the data
    folder (`vocabularies/concept/<file>`), which DuckDB reads (vocabularies.py). `incomplete` is set
    while an import writes it, and stays set on one that stopped halfway."""

    __tablename__ = "vocabularies"

    vocabulary_id: Mapped[str] = mapped_column(String(100), primary_key=True)
    vocabulary_name: Mapped[str | None] = mapped_column(String(500), nullable=True)
    vocabulary_version: Mapped[str | None] = mapped_column(String(500), nullable=True)
    release: Mapped[str | None] = mapped_column(String(200), nullable=True)
    concept_count: Mapped[int] = mapped_column(Integer, default=0)
    domains: Mapped[list] = mapped_column(JSON, default=list)
    source: Mapped[str] = mapped_column(String(1000), default="")
    file: Mapped[str] = mapped_column(String(100))
    incomplete: Mapped[bool] = mapped_column(Boolean, default=False)
    imported_by: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    imported_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)


class Dictionary(Base):
    """A data dictionary installed for the instance: its summary as the site holds it
    (`DataDictionary`), and its unit conversions and recommended units."""

    __tablename__ = "dictionaries"

    id: Mapped[str] = mapped_column(String(100), primary_key=True)
    body: Mapped[dict] = mapped_column(JSON, default=dict)
    units: Mapped[dict] = mapped_column(JSON, default=dict)
    updated_by: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)


class DictionaryConceptSet(Base):
    """One concept set of a data dictionary (`StoredConceptSet`), whole."""

    __tablename__ = "dictionary_concept_sets"

    id: Mapped[str] = mapped_column(String(100), primary_key=True)
    dictionary_id: Mapped[str] = mapped_column(ForeignKey("dictionaries.id", ondelete="CASCADE"), index=True)
    body: Mapped[dict] = mapped_column(JSON, default=dict)


class GitCredential(Base):
    """A user's token for a git host (`gitlab.com`, `forge.example:8443`), sealed (crypto.py,
    with `git:<user id>:<host>` as associated data). Per user and host, never per element: nobody
    pushes with another's token. The API says whether one is set, never what it is."""

    __tablename__ = "git_credentials"

    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)
    host: Mapped[str] = mapped_column(String(255), primary_key=True)
    secret: Mapped[str] = mapped_column(String(4096))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)


class GitRemote(Base):
    """An element linked to a git repository: the instance (`entity_id` ""), a protocol, a protocol
    template or a cost table (by its id in its library). Its address holds no credentials. Two
    cursors, as Linkr's: `synced_oid`, the last commit this instance and the remote agreed on (a
    push, later a pull that took everything), and `reviewed_oid`, the remote head the user has
    decided on: a push is refused while the remote is past it, so that nobody's work is written
    over unseen."""

    __tablename__ = "git_remotes"

    scope: Mapped[str] = mapped_column(String(20), primary_key=True)
    entity_id: Mapped[str] = mapped_column(String(100), primary_key=True, default="")
    url: Mapped[str] = mapped_column(String(1024))
    branch: Mapped[str] = mapped_column(String(255), default="main")
    synced_oid: Mapped[str | None] = mapped_column(String(40), nullable=True)
    reviewed_oid: Mapped[str | None] = mapped_column(String(40), nullable=True)
    linked_by: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    linked_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)
    pushed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
