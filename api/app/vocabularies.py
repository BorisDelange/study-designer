"""The instance's OHDSI vocabularies: the concepts of each, rewritten as Parquet by DuckDB in the
data folder (`vocabularies/concept/<file>.parquet`), and searched there. Their summaries are rows of
the database (`Vocabulary`); a full ATHENA release is several GB, which stays out of it.

An import is an upload then two jobs, as the site's import dialog has two steps: the ZIP (or the
CONCEPT and VOCABULARY tables, CSV or Parquet) is uploaded in chunks; *inspect* finds the tables,
counts the concepts per vocabulary and reads VOCABULARY; *import* writes the vocabularies ticked.
The page polls the job. The jobs run in a thread of the server's process, and their state is kept
in memory: the server runs as one process (uvicorn's default, the image's command).

What reads the files follows the site's reader (`athena.ts`): a tab-separated CSV with no quoting
(ATHENA's), or a comma-separated one with RFC 4180 quotes; a row with no whole-number concept id or
no vocabulary is skipped; a name's words are its runs of letters and digits, lowercase, and a query
matches when each of its words starts one of the name's.
"""

from __future__ import annotations

import hashlib
import json
import os
import re
import secrets
import shutil
import threading
import time
import zipfile
from collections.abc import Callable
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

import duckdb
from sqlalchemy import delete, select
from sqlalchemy.orm import Session, sessionmaker

from app import activity
from app.config import Settings
from app.models import User, Vocabulary, now

CONCEPT_COLUMNS = ("concept_id", "concept_name", "domain_id", "vocabulary_id", "concept_class_id", "standard_concept", "concept_code", "invalid_reason")
REQUIRED = ("concept_id", "concept_name", "vocabulary_id")
TABLE_EXTENSIONS = (".csv", ".tsv", ".txt", ".parquet")
MAX_WORD = 40
UPLOAD_AGE = 24 * 3600


class VocabularyError(Exception):
    """A refusal the site translates by its code (`no_concept`, `bad_concept`…)."""

    def __init__(self, code: str, message: str):
        super().__init__(message)
        self.code = code


# ── Places ──


def root(settings: Settings) -> Path:
    d = settings.data_dir / "vocabularies"
    (d / "concept").mkdir(parents=True, exist_ok=True)
    return d


def concept_file(vocabulary_id: str) -> str:
    """A vocabulary's file name: from its id's hash, as an id may hold any character."""
    return "v-" + hashlib.sha256(vocabulary_id.encode()).hexdigest()[:24] + ".parquet"


def uploads_dir(settings: Settings) -> Path:
    d = settings.data_dir / "_uploads"
    d.mkdir(parents=True, exist_ok=True)
    return d


# ── Words ──

_WORD = re.compile(r"[^\W_]+")


def name_words(name: str) -> list[str]:
    seen: dict[str, None] = {}
    for w in _WORD.findall(name.lower()):
        if len(w) <= MAX_WORD:
            seen.setdefault(w)
    return list(seen)


# DuckDB's form of the same words: each run of other characters becomes one space, and a space
# leads and ends, so that ` word` finds a word's start.
NAME_NORM = "' ' || regexp_replace(lower(concept_name), '[^\\p{L}\\p{N}]+', ' ', 'g') || ' '"


def table_name(file_name: str) -> str:
    base = re.sub(r"^.*[\\/]", "", file_name.lower())
    return re.sub(r"\.[^.]+$", "", base)


# ── Reading the tables ──


def _source(path: Path) -> str:
    """The SQL that reads a table file, every column as text."""
    p = str(path).replace("'", "''")
    if path.suffix.lower() == ".parquet":
        return f"(SELECT * FROM read_parquet('{p}'))"
    with path.open("rb") as f:
        head = f.readline().decode("utf-8", "replace")
    if "\t" in head:
        options = "delim='\\t', quote='', escape=''"
    else:
        options = "delim=',', quote='\"', escape='\"'"
    return f"(SELECT * FROM read_csv('{p}', {options}, header=true, all_varchar=true, null_padding=true, strict_mode=false))"


def _columns(con: duckdb.DuckDBPyConnection, source: str) -> set[str]:
    return {r[0].lower() for r in con.execute(f"DESCRIBE SELECT * FROM {source}").fetchall()}


def _col(cols: set[str], name: str) -> str:
    # Spaces, tabs and a CRLF's carriage return, as the site's `trim()`.
    return f"coalesce(trim(CAST({name} AS VARCHAR), ' \t\r\n'), '')" if name in cols else "''"


def _clean_concepts(con: duckdb.DuckDBPyConnection, source: str) -> str:
    """The CONCEPT table's usable rows, typed and trimmed, as the site reads them."""
    cols = _columns(con, source)
    if not all(c in cols for c in REQUIRED):
        raise VocabularyError("bad_concept", "The CONCEPT table lacks concept_id, concept_name or vocabulary_id.")
    select_cols = ", ".join(f"{_col(cols, c)} AS {c}" for c in CONCEPT_COLUMNS if c != "concept_id")
    return (
        f"(SELECT CAST({_col(cols, 'concept_id')} AS BIGINT) AS concept_id, {select_cols} FROM {source} "
        f"WHERE regexp_full_match({_col(cols, 'concept_id')}, '[0-9]{{1,15}}') AND {_col(cols, 'vocabulary_id')} <> '')"
    )


@dataclass
class Tables:
    concept: Path | None = None
    vocabulary: Path | None = None
    concept_name: str = ""


def find_tables(files: list[Path], work: Path, max_bytes: int) -> Tables:
    """The CONCEPT and VOCABULARY tables among the files uploaded, out of a ZIP when one is. Only
    those two are taken out, each under a name of its own, within the size bound."""
    found = Tables()
    for path in files:
        if path.suffix.lower() == ".zip":
            try:
                archive = zipfile.ZipFile(path)
            except zipfile.BadZipFile as err:
                raise VocabularyError("bad_zip", "The ZIP file could not be read.") from err
            with archive:
                for info in archive.infolist():
                    kind = table_name(info.filename)
                    ext = Path(info.filename).suffix.lower()
                    if info.is_dir() or ext not in TABLE_EXTENSIONS or kind not in ("concept", "vocabulary") or getattr(found, kind):
                        continue
                    target = work / f"{kind}{ext}"
                    _extract(archive, info, target, max_bytes)
                    setattr(found, kind, target)
                    if kind == "concept":
                        found.concept_name = info.filename
        else:
            kind = table_name(path.name.split("-", 1)[-1])
            if kind in ("concept", "vocabulary") and not getattr(found, kind) and path.suffix.lower() in TABLE_EXTENSIONS:
                setattr(found, kind, path)
                if kind == "concept":
                    found.concept_name = path.name.split("-", 1)[-1]
    return found


def _extract(archive: zipfile.ZipFile, info: zipfile.ZipInfo, target: Path, max_bytes: int) -> None:
    """One member, copied by blocks and counted as it is: the size the ZIP declares is not trusted."""
    written = 0
    with archive.open(info) as src, target.open("wb") as dst:
        while block := src.read(1 << 20):
            written += len(block)
            if written > max_bytes:
                raise VocabularyError("too_large", "The vocabularies are larger than this server accepts.")
            dst.write(block)


def read_vocabularies(path: Path) -> list[dict]:
    with duckdb.connect() as con:
        source = _source(path)
        cols = _columns(con, source)
        if "vocabulary_id" not in cols:
            return []
        rows = con.execute(
            f"SELECT {_col(cols, 'vocabulary_id')}, {_col(cols, 'vocabulary_name')}, {_col(cols, 'vocabulary_version')} FROM {source}"
        ).fetchall()
    return [{"vocabularyId": v, "vocabularyName": n or None, "vocabularyVersion": ver or None} for v, n, ver in rows if v]


def count_concepts(path: Path) -> dict[str, int]:
    with duckdb.connect() as con:
        source = _source(path)
        cols = _columns(con, source)
        if "vocabulary_id" not in cols:
            raise VocabularyError("bad_concept", "The CONCEPT table has no vocabulary_id column.")
        vid = _col(cols, "vocabulary_id")
        rows = con.execute(f"SELECT {vid}, count(*) FROM {source} WHERE {vid} <> '' GROUP BY 1").fetchall()
    return {v: int(n) for v, n in rows}


def inspect(files: list[Path], work: Path, settings: Settings) -> dict:
    tables = find_tables(files, work, settings.max_vocabulary_gb * 1024**3)
    if not tables.concept:
        raise VocabularyError("no_concept", "No CONCEPT table among the files.")
    vocabularies = read_vocabularies(tables.vocabulary) if tables.vocabulary else []
    release = next((v["vocabularyVersion"] for v in vocabularies if v["vocabularyId"] == "None"), None)
    return {
        "conceptFile": tables.concept_name,
        "release": release,
        # `None` is the release stamp, not a vocabulary with concepts.
        "vocabularies": [v for v in vocabularies if v["vocabularyId"] != "None"],
        "conceptCounts": count_concepts(tables.concept),
    }


def plan_import(selected: list[str] | None, counts: dict[str, int]) -> list[str]:
    """The vocabularies an import replaces: ticked (all when none could be) and in the CONCEPT table."""
    ticked = selected if selected is not None else list(counts)
    return sorted({v for v in ticked if counts.get(v, 0) > 0})


# ── Writing ──


def write_vocabularies(
    concept: Path,
    targets: list[str],
    settings: Settings,
    on_written: Callable[[str, int, list[str]], None],
    cancelled: Callable[[], bool],
) -> None:
    """Each target's concepts, in a Parquet file of its own: read once from the table into a staging
    file ordered by vocabulary, then copied out vocabulary by vocabulary, each file moved into place
    whole, so a reader never sees half of one."""
    if not targets:
        return
    base = root(settings)
    staging = base / f".staging-{secrets.token_hex(6)}.parquet"
    try:
        with duckdb.connect() as con:
            clean = _clean_concepts(con, _source(concept))
            con.execute("CREATE TEMP TABLE targets(v VARCHAR)")
            con.executemany("INSERT INTO targets VALUES (?)", [[t] for t in targets])
            out = str(staging).replace("'", "''")
            con.execute(f"COPY (SELECT *, {NAME_NORM} AS name_norm FROM {clean} WHERE vocabulary_id IN (SELECT v FROM targets) ORDER BY vocabulary_id) TO '{out}' (FORMAT parquet)")
            for vocabulary_id in targets:
                if cancelled():
                    return
                final = base / "concept" / concept_file(vocabulary_id)
                part = final.with_suffix(".part")
                dest = str(part).replace("'", "''")
                con.execute(f"COPY (SELECT * FROM read_parquet('{out}') WHERE vocabulary_id = $v ORDER BY concept_id) TO '{dest}' (FORMAT parquet)", {"v": vocabulary_id})
                count, domains = con.execute(
                    f"SELECT count(*), list_sort(list_distinct(list(domain_id) FILTER (WHERE domain_id <> ''))) FROM read_parquet('{dest}')"
                ).fetchone()
                os.replace(part, final)
                on_written(vocabulary_id, int(count), list(domains or []))
    finally:
        staging.unlink(missing_ok=True)


def remove_files(settings: Settings, vocabulary_ids: list[str] | None = None) -> None:
    folder = root(settings) / "concept"
    if vocabulary_ids is None:
        shutil.rmtree(folder, ignore_errors=True)
        folder.mkdir(parents=True, exist_ok=True)
        return
    for v in vocabulary_ids:
        (folder / concept_file(v)).unlink(missing_ok=True)


# ── Reading ──

CONCEPT_OUT = (
    "concept_id AS conceptId, concept_name AS conceptName, domain_id AS domainId, vocabulary_id AS vocabularyId, "
    "concept_class_id AS conceptClassId, standard_concept AS standardConcept, concept_code AS conceptCode, invalid_reason AS invalidReason"
)


def _files(db: Session, settings: Settings, vocabulary_ids: list[str]) -> list[str]:
    q = select(Vocabulary.vocabulary_id).where(Vocabulary.incomplete.is_(False))
    if vocabulary_ids:
        q = q.where(Vocabulary.vocabulary_id.in_(vocabulary_ids))
    folder = root(settings) / "concept"
    paths = [folder / concept_file(v) for v in db.scalars(q)]
    return [str(p) for p in paths if p.exists()]


def _rows(cursor: duckdb.DuckDBPyConnection) -> list[dict]:
    names = [d[0] for d in cursor.description]
    return [dict(zip(names, r, strict=True)) for r in cursor.fetchall()]


def search(db: Session, settings: Settings, query: str, vocabularies: list[str], domains: list[str], standards: list[str], limit: int) -> dict:
    """Concepts matching a query (a concept id, a code, or the start of words of the name) and the
    filters, best first: the id, the code, the exact name, then standard ones and shorter names."""
    files = _files(db, settings, vocabularies)
    if not files:
        return {"concepts": [], "more": False}
    q = query.strip()
    words = name_words(q)
    concept_id = int(q) if re.fullmatch(r"[0-9]{1,15}", q) else None
    where: list[str] = []
    params: dict[str, Any] = {"limit": limit + 1, "exact": q.lower(), "code": q, "id": concept_id if concept_id is not None else -1}
    if domains:
        where.append("domain_id IN (SELECT unnest($domains))")
        params["domains"] = domains
    kinds = [s for s in standards if s in ("S", "C", "N")]
    if kinds:
        where.append("(CASE WHEN standard_concept IN ('S', 'C') THEN standard_concept ELSE 'N' END) IN (SELECT unnest($kinds))")
        params["kinds"] = kinds
    if q:
        match = ["concept_id = $id", "concept_code = $code"]
        if words:
            for i, w in enumerate(words):
                params[f"w{i}"] = f"% {w}%"
            match.append("(" + " AND ".join(f"name_norm LIKE $w{i}" for i in range(len(words))) + ")")
        where.append("(" + " OR ".join(match) + ")")
    sql = (
        f"SELECT {CONCEPT_OUT} FROM read_parquet($files) "
        + (f"WHERE {' AND '.join(where)} " if where else "")
        + "ORDER BY (CASE WHEN concept_id = $id THEN 0 WHEN concept_code = $code THEN 1 WHEN lower(concept_name) = $exact THEN 2 ELSE 3 END) * 2 "
        + "+ (CASE WHEN standard_concept = 'S' THEN 0 ELSE 1 END), length(concept_name), concept_name LIMIT $limit"
    )
    params["files"] = files
    with duckdb.connect() as con:
        rows = _rows(con.execute(sql, params))
    return {"concepts": rows[:limit], "more": len(rows) > limit}


def concepts_of(db: Session, settings: Settings, vocabulary_id: str, limit: int) -> list[dict]:
    files = _files(db, settings, [vocabulary_id])
    if not files:
        return []
    with duckdb.connect() as con:
        return _rows(con.execute(f"SELECT {CONCEPT_OUT} FROM read_parquet($files) ORDER BY concept_id LIMIT $limit", {"files": files, "limit": limit}))


def concept(db: Session, settings: Settings, concept_id: int) -> dict | None:
    files = _files(db, settings, [])
    if not files:
        return None
    with duckdb.connect() as con:
        rows = _rows(con.execute(f"SELECT {CONCEPT_OUT} FROM read_parquet($files) WHERE concept_id = $id LIMIT 1", {"files": files, "id": concept_id}))
    return rows[0] if rows else None


def vocabulary_out(v: Vocabulary) -> dict:
    out = {
        "vocabularyId": v.vocabulary_id,
        "vocabularyName": v.vocabulary_name,
        "vocabularyVersion": v.vocabulary_version,
        "release": v.release,
        "conceptCount": v.concept_count,
        "domains": v.domains or [],
        "source": v.source,
        "importedAt": v.imported_at.isoformat(),
    }
    if v.incomplete:
        out["incomplete"] = True
    return out


# ── Uploads and jobs ──


@dataclass
class Upload:
    id: str
    user_id: int
    folder: Path
    files: list[dict]
    created: float = field(default_factory=time.time)

    def paths(self) -> list[Path]:
        return [self.folder / f["stored"] for f in self.files]


@dataclass
class Job:
    id: str
    user_id: int
    kind: str
    status: str = "running"
    progress: dict = field(default_factory=lambda: {"rows": 0, "bytesRead": 0, "totalBytes": 0})
    result: Any = None
    error: dict | None = None
    cancel: threading.Event = field(default_factory=threading.Event)
    ended: float = 0.0

    def out(self) -> dict:
        return {"id": self.id, "kind": self.kind, "status": self.status, "progress": self.progress, "result": self.result, "error": self.error}


_lock = threading.Lock()
UPLOADS: dict[str, Upload] = {}
JOBS: dict[str, Job] = {}


def safe_name(name: str) -> str:
    base = re.sub(r"^.*[\\/]", "", name)
    return re.sub(r"[^A-Za-z0-9._-]+", "_", base)[:120] or "file"


def new_upload(settings: Settings, user: User, files: list[dict]) -> Upload:
    collect_stale(settings)
    upload_id = secrets.token_hex(12)
    folder = uploads_dir(settings) / upload_id
    folder.mkdir()
    entries = [{"name": f["name"], "size": int(f["size"]), "stored": f"{i}-{safe_name(f['name'])}", "received": 0} for i, f in enumerate(files)]
    for e in entries:
        (folder / e["stored"]).touch()
    upload = Upload(upload_id, user.id, folder, entries)
    (folder / "upload.json").write_text(json.dumps({"user": user.id, "files": entries}))
    with _lock:
        UPLOADS[upload_id] = upload
    return upload


def drop_upload(upload_id: str) -> None:
    with _lock:
        upload = UPLOADS.pop(upload_id, None)
    if upload:
        shutil.rmtree(upload.folder, ignore_errors=True)


def collect_stale(settings: Settings) -> None:
    """Uploads left a day ago (a tab closed before the import), and their files, go."""
    cutoff = time.time() - UPLOAD_AGE
    with _lock:
        stale = [u for u in UPLOADS.values() if u.created < cutoff]
    for u in stale:
        drop_upload(u.id)
    with _lock:
        live = set(UPLOADS)
    for folder in uploads_dir(settings).iterdir():
        if folder.name not in live and folder.stat().st_mtime < cutoff:
            shutil.rmtree(folder, ignore_errors=True)


def start_job(kind: str, user: User, work: Callable[[Job], Any]) -> Job:
    job = Job(secrets.token_hex(12), user.id, kind)
    with _lock:
        # Finished jobs are kept an hour, for the page to read their end.
        cutoff = time.time() - 3600
        for old in [j for j in JOBS.values() if j.status != "running" and j.ended < cutoff]:
            JOBS.pop(old.id, None)
        JOBS[job.id] = job

    def run() -> None:
        try:
            job.result = work(job)
            job.status = "cancelled" if job.cancel.is_set() else "done"
        except VocabularyError as err:
            job.status, job.error = "error", {"code": err.code, "message": str(err)}
        except Exception as err:  # noqa: BLE001  (the page shows it; the server goes on)
            job.status, job.error = "error", {"code": "import_failed", "message": str(err)}
        job.ended = time.time()

    threading.Thread(target=run, name=f"vocabulary-{kind}", daemon=True).start()
    return job


def import_work(upload: Upload, body: dict, user: User, settings: Settings, sessions: sessionmaker) -> Callable[[Job], Any]:
    """The import job: the ticked vocabularies marked incomplete, written, then summarised."""

    def work(job: Job) -> list[dict]:
        counts = {str(k): int(v) for k, v in (body.get("conceptCounts") or {}).items()}
        targets = plan_import(body.get("selected"), counts)
        known = {v["vocabularyId"]: v for v in body.get("vocabularies") or []}
        tables = find_tables(upload.paths(), upload.folder, settings.max_vocabulary_gb * 1024**3)
        if not tables.concept:
            raise VocabularyError("no_concept", "No CONCEPT table among the files.")
        total = sum(counts.get(t, 0) for t in targets)
        job.progress = {"rows": 0, "bytesRead": 0, "totalBytes": total}
        imported_at = now()
        with sessions() as db:
            for t in targets:
                row = db.get(Vocabulary, t) or Vocabulary(vocabulary_id=t, file=concept_file(t))
                row.vocabulary_name = known.get(t, {}).get("vocabularyName")
                row.vocabulary_version = known.get(t, {}).get("vocabularyVersion")
                row.release = body.get("release")
                row.source = str(body.get("sourceName") or "")[:1000]
                row.incomplete, row.concept_count, row.domains = True, 0, []
                row.imported_by, row.imported_at = user.id, imported_at
                db.add(row)
            db.commit()
        done: list[dict] = []

        def written(vocabulary_id: str, count: int, domains: list[str]) -> None:
            with sessions() as db:
                row = db.get(Vocabulary, vocabulary_id)
                if row:
                    row.concept_count, row.domains, row.incomplete = count, domains, False
                    db.commit()
                    done.append(vocabulary_out(row))
            rows = job.progress["rows"] + count
            job.progress = {"rows": rows, "bytesRead": rows, "totalBytes": total}

        try:
            write_vocabularies(tables.concept, targets, settings, written, job.cancel.is_set)
        finally:
            with sessions() as db:
                activity.log(db, db.get(User, user.id), "vocabulary.import", "vocabulary", ",".join(targets)[:200], settings.activity_retention_days, vocabularies=[d["vocabularyId"] for d in done])
                db.commit()
            drop_upload(upload.id)
        return done

    return work


def delete_all(db: Session, settings: Settings) -> None:
    db.execute(delete(Vocabulary))
    remove_files(settings)
