"""The working copies of the elements linked to a git repository, and what is done with them.

One working copy per element, under the data folder (`git/<scope>/<id>/`), a scratch area every
user of the element shares: each operation fetches the remote branch, points HEAD and the index at
it (the files left alone), then lays over it the tree the page built (a ZIP, the files the element's
export writes: the server never reads them), so that git's status is what a push would change. A
first push to an empty repository starts its branch. Commits are made as Study Designer; who pushed
is named in the message. One lock per working copy: the API runs as one process.
"""

from __future__ import annotations

import io
import re
import shutil
import threading
import zipfile
from dataclasses import dataclass
from pathlib import Path, PurePosixPath

from app.config import Settings
from app.git_remote import BRANCH, OID, GitFailed, Remote, run_git, with_token

SCOPES = ("instance", "protocol", "template", "cost-reference")
ENTITY_ID = re.compile(r"^[A-Za-z0-9_-]{1,100}$")
COMMITTER = ("Study Designer", "versioning@study-designer")
DIFF_BYTES = 256 * 1024
DIFF_LINES = 1000

_locks: dict[Path, threading.Lock] = {}
_locks_guard = threading.Lock()


class TreeRefused(Exception):
    def __init__(self, code: str, message: str):
        super().__init__(message)
        self.code = code
        self.message = message


def lock_for(path: Path) -> threading.Lock:
    with _locks_guard:
        return _locks.setdefault(path, threading.Lock())


def work_dir(settings: Settings, scope: str, entity_id: str) -> Path:
    root = settings.data_dir / "git" / scope
    return root / "instance" if scope == "instance" else root / entity_id


def remove_work_dir(settings: Settings, scope: str, entity_id: str) -> None:
    shutil.rmtree(work_dir(settings, scope, entity_id), ignore_errors=True)


def _git(settings: Settings, repo: Path, args: list[str], remote: Remote | None = None, token: str | None = None, input_: bytes | None = None) -> str:
    return run_git(args, settings, cwd=repo, token=token, ssh=bool(remote and remote.scheme == "ssh"), input_=input_)


def ensure_repo(settings: Settings, repo: Path, remote: Remote) -> None:
    """The working copy, made when missing, made again when the element moved to another remote."""
    if (repo / ".git").is_dir():
        try:
            if _git(settings, repo, ["remote", "get-url", "origin"]).strip() == remote.url:
                return
        except GitFailed:
            pass
        shutil.rmtree(repo, ignore_errors=True)
    repo.mkdir(parents=True, exist_ok=True)
    _git(settings, repo, ["init", "-q"])
    _git(settings, repo, ["remote", "add", "origin", remote.url])


def remote_head(settings: Settings, remote: Remote, branch: str, token: str | None) -> str | None:
    """The commit the remote's branch is at; None when the branch does not exist (an empty repository)."""
    out = run_git(["ls-remote", "--", with_token(remote, token), f"refs/heads/{branch}"], settings, token=token, ssh=remote.scheme == "ssh")
    for line in out.splitlines():
        oid, _, ref = line.partition("\t")
        if ref == f"refs/heads/{branch}" and OID.match(oid):
            return oid
    return None


def list_branches(settings: Settings, remote: Remote, token: str | None) -> tuple[list[str], str | None]:
    """The remote's branches and its default one (what HEAD points at)."""
    out = run_git(["ls-remote", "--symref", "--", with_token(remote, token), "HEAD", "refs/heads/*"], settings, token=token, ssh=remote.scheme == "ssh")
    branches, default = [], None
    for line in out.splitlines():
        if line.startswith("ref: "):
            target, _, name = line[5:].partition("\t")
            if name == "HEAD" and target.startswith("refs/heads/"):
                default = target[len("refs/heads/"):]
            continue
        _, _, ref = line.partition("\t")
        if ref.startswith("refs/heads/"):
            branches.append(ref[len("refs/heads/"):])
    return sorted(branches), default


def _fetch(settings: Settings, repo: Path, remote: Remote, branch: str, token: str | None) -> str | None:
    """HEAD and the index at the remote branch's head (the files untouched); that head, or None."""
    head = remote_head(settings, remote, branch, token)
    if head is None:
        # An empty repository, or a new branch: start it with no history.
        _git(settings, repo, ["symbolic-ref", "HEAD", f"refs/heads/{branch}"])
        _git(settings, repo, ["read-tree", "--empty"])
        if _has_commits(settings, repo):
            _git(settings, repo, ["update-ref", "-d", f"refs/heads/{branch}"])
        return None
    _git(settings, repo, ["fetch", "-q", "--depth", "1", "--", with_token(remote, token), f"refs/heads/{branch}"], remote, token)
    _git(settings, repo, ["symbolic-ref", "HEAD", f"refs/heads/{branch}"])
    _git(settings, repo, ["update-ref", f"refs/heads/{branch}", "FETCH_HEAD"])
    _git(settings, repo, ["read-tree", "HEAD"])
    return head


def _has_commits(settings: Settings, repo: Path) -> bool:
    try:
        _git(settings, repo, ["rev-parse", "--verify", "-q", "HEAD"])
        return True
    except GitFailed:
        return False


def _safe_path(name: str) -> PurePosixPath | None:
    p = PurePosixPath(name)
    if not name or name.endswith("/") or p.is_absolute() or ".." in p.parts or "\\" in name:
        return None
    if any(part.lower() in (".git", ".lfsconfig") or part.lower().startswith(".git") and part.lower() not in (".gitignore", ".gitattributes") for part in p.parts):
        return None
    return p


def lay_tree(settings: Settings, repo: Path, tree: bytes) -> int:
    """The working copy's files replaced by the ZIP's (`.git` kept); how many files it holds."""
    try:
        archive = zipfile.ZipFile(io.BytesIO(tree))
    except zipfile.BadZipFile:
        raise TreeRefused("bad_tree", "The tree sent is not a ZIP.") from None
    entries = [i for i in archive.infolist() if not i.is_dir()]
    limit = settings.git_max_tree_mb * 1024 * 1024
    if sum(i.file_size for i in entries) > limit or len(entries) > 20000:
        raise TreeRefused("tree_too_large", "The tree is larger than the server accepts.")
    paths = []
    for info in entries:
        p = _safe_path(info.filename)
        if p is None:
            raise TreeRefused("bad_tree", f"A path the tree may not hold: {info.filename}")
        paths.append((info, p))
    for child in repo.iterdir():
        if child.name == ".git":
            continue
        shutil.rmtree(child) if child.is_dir() and not child.is_symlink() else child.unlink()
    written = 0
    for info, p in paths:
        target = repo.joinpath(*p.parts)
        target.parent.mkdir(parents=True, exist_ok=True)
        with archive.open(info) as src, open(target, "wb") as dst:
            copied = 0
            while chunk := src.read(1 << 16):
                copied += len(chunk)
                written += len(chunk)
                if copied > info.file_size or written > limit:
                    raise TreeRefused("tree_too_large", "The tree is larger than the server accepts.")
                dst.write(chunk)
    return len(paths)


@dataclass
class Change:
    path: str
    status: str  # added, modified, deleted, renamed
    old_path: str | None
    size: int | None

    def out(self) -> dict:
        return {"path": self.path, "status": self.status, "oldPath": self.old_path, "size": self.size}


def _changes(settings: Settings, repo: Path) -> list[Change]:
    _git(settings, repo, ["add", "-A"])
    base = ["diff", "--cached", "--name-status", "-z", "-M"] + (["HEAD"] if _has_commits(settings, repo) else [])
    if not _has_commits(settings, repo):
        names = [n for n in _git(settings, repo, ["ls-files", "-z"]).split("\0") if n]
        return [Change(n, "added", None, (repo / n).stat().st_size) for n in names]
    fields = [f for f in _git(settings, repo, base).split("\0") if f != ""]
    out, i = [], 0
    kinds = {"A": "added", "M": "modified", "D": "deleted", "T": "modified"}
    while i < len(fields):
        code = fields[i]
        if code.startswith("R") or code.startswith("C"):
            old, new = fields[i + 1], fields[i + 2]
            out.append(Change(new, "renamed", old, _size(repo, new)))
            i += 3
        else:
            path = fields[i + 1]
            kind = kinds.get(code[0], "modified")
            out.append(Change(path, kind, None, None if kind == "deleted" else _size(repo, path)))
            i += 2
    return sorted(out, key=lambda c: c.path)


def _size(repo: Path, path: str) -> int | None:
    f = repo / path
    return f.stat().st_size if f.is_file() else None


def status(settings: Settings, repo: Path, remote: Remote, branch: str, token: str | None, tree: bytes) -> tuple[list[Change], str | None]:
    """What a push of `tree` would change on the remote branch, and the branch's head."""
    head = _fetch(settings, repo, remote, branch, token)
    lay_tree(settings, repo, tree)
    return _changes(settings, repo), head


def _text(data: bytes | None) -> str | None:
    if data is None:
        return None
    if b"\0" in data[:8000]:
        return None
    data = data[:DIFF_BYTES]
    text = data.decode("utf-8", errors="replace")
    return "\n".join(text.split("\n")[:DIFF_LINES])


def diff(settings: Settings, repo: Path, remote: Remote, branch: str, token: str | None, tree: bytes, path: str, old_path: str | None = None) -> dict:
    """One file before (on the remote) and after (in the tree), as text when it is text."""
    if _safe_path(path) is None or (old_path and _safe_path(old_path) is None):
        raise TreeRefused("bad_path", "No such file in the tree.")
    head = _fetch(settings, repo, remote, branch, token)
    lay_tree(settings, repo, tree)
    before = None
    if head:
        try:
            before = run_git(["show", f"HEAD:{old_path or path}"], settings, cwd=repo).encode()
        except GitFailed:
            before = None
    target = repo / path
    after = target.read_bytes() if target.is_file() else None
    binary = (before is not None and _text(before) is None) or (after is not None and _text(after) is None)
    return {"path": path, "before": None if binary else _text(before), "after": None if binary else _text(after), "binary": binary}


def commit_and_push(settings: Settings, repo: Path, remote: Remote, branch: str, token: str | None, tree: bytes, message: str, pusher: str, paths: list[str] | None = None) -> tuple[str | None, str | None, int]:
    """Commit the tree (or the paths picked of it) on the remote branch and push it. The head the
    remote was at, the commit pushed (None when there was nothing to commit), and how many files changed."""
    if not BRANCH.match(branch):
        raise TreeRefused("bad_branch", "Not a branch's name.")
    head = _fetch(settings, repo, remote, branch, token)
    lay_tree(settings, repo, tree)
    changes = _changes(settings, repo)
    if paths is not None:
        picked = set(paths)
        if any(_safe_path(p) is None for p in picked):
            raise TreeRefused("bad_path", "No such file in the tree.")
        # The index back at the remote's, then only the files picked (a deletion and a rename's two ends included).
        _git(settings, repo, ["read-tree", "HEAD"] if head else ["read-tree", "--empty"])
        chosen = [c for c in changes if c.path in picked]
        add = sorted({p for c in chosen for p in (c.path, c.old_path) if p})
        if add:
            _git(settings, repo, ["add", "-A", "--", *add])
        changes = chosen
    if not changes:
        return head, None, 0
    body = f"{message.strip()}\n\nPushed from Study Designer by {pusher}."
    name, email = COMMITTER
    run_git(["-c", f"user.name={name}", "-c", f"user.email={email}", "commit", "-q", "-F", "-"], settings, cwd=repo, input_=body.encode())
    oid = _git(settings, repo, ["rev-parse", "HEAD"]).strip()
    _git(settings, repo, ["push", "-q", "--", with_token(remote, token), f"HEAD:refs/heads/{branch}"], remote, token)
    return head, oid, len(changes)
