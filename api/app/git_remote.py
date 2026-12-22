"""What a git remote may be, and how git is run against one (Linkr's measures, written again).

- **Remotes**: `https://…`, `ssh://…` and `user@host:path` only: no local path, `file://`, `ext::`,
  nor a host that would read as an option. Local paths only with `SD_GIT_ALLOW_LOCAL_REMOTES` (tests).
- **The internal network**: an https host is resolved, and a loopback, private, link-local,
  reserved, multicast or unspecified address is refused, as are `*.localhost` and hosts written
  with `%`. The operator lets the server reach a forge of the hospital's own with
  `SD_GIT_ALLOWED_HOSTS`, which also allows plain http to it. DNS rebinding between this check and
  git's own resolution is an accepted risk. ssh hosts are not checked (no token goes there; the
  server's own ssh setup is used), and their error text is not shown.
- **Git's environment**: no prompt, a temporary HOME, no system or global config, no credential
  helper, no redirect, only the https and ssh protocols, LFS files not fetched. The token goes in
  the URL of one call only and is scrubbed from every message.
"""

from __future__ import annotations

import ipaddress
import os
import re
import socket
import subprocess
import tempfile
from dataclasses import dataclass
from pathlib import Path
from urllib.parse import quote, urlsplit, urlunsplit

from app.config import Settings

BRANCH = re.compile(r"^[A-Za-z0-9_][\w./-]*$")
OID = re.compile(r"^[0-9a-f]{40}$")
SCP_LIKE = re.compile(r"^(?P<user>[A-Za-z0-9._-]+)@(?P<host>[A-Za-z0-9.-]+):(?P<path>[^\s]+)$")


class RemoteRefused(Exception):
    """A remote the server will not reach, with the code the site translates."""

    def __init__(self, code: str, message: str):
        super().__init__(message)
        self.code = code
        self.message = message


@dataclass(frozen=True)
class Remote:
    url: str  # as stored: no credentials in it
    scheme: str  # https, http, ssh, local
    host: str  # lowercased, with a port that is not the scheme's default; "" for a local path


def _host_port(host: str, port: int | None, scheme: str) -> str:
    default = {"https": 443, "http": 80, "ssh": 22}.get(scheme)
    return f"{host.lower()}:{port}" if port and port != default else host.lower()


def _refuse_internal(host: str, settings: Settings, allowed: bool) -> None:
    if allowed:
        return
    if host.endswith(".localhost") or host == "localhost" or "%" in host:
        raise RemoteRefused("internal_host", "This host is on the server's own network.")
    try:
        infos = socket.getaddrinfo(host, None)
    except (socket.gaierror, UnicodeError):
        raise RemoteRefused("unknown_host", "This host cannot be found.") from None
    for info in infos:
        address = ipaddress.ip_address(info[4][0].split("%")[0])
        if address.is_loopback or address.is_private or address.is_link_local or address.is_reserved or address.is_multicast or address.is_unspecified:
            raise RemoteRefused("internal_host", "This host is on the server's own network.")


def parse_remote(url: str, settings: Settings, resolve: bool = True) -> Remote:
    """The remote `url` names, or `RemoteRefused`. Credentials written in it are dropped."""
    url = (url or "").strip()
    if not url or any(c.isspace() for c in url) or url.startswith("-") or "::" in url.split("/", 1)[0]:
        raise RemoteRefused("bad_remote", "This is not a repository's address.")
    scp = SCP_LIKE.match(url)
    if scp:
        if scp["host"].startswith("-"):
            raise RemoteRefused("bad_remote", "This is not a repository's address.")
        return Remote(url=url, scheme="ssh", host=scp["host"].lower())
    parts = urlsplit(url)
    scheme = parts.scheme.lower()
    if scheme in ("", "file") and settings.git_allow_local_remotes:
        path = parts.path if scheme == "file" else url
        if Path(path).is_absolute():
            return Remote(url=path, scheme="local", host="")
    if scheme not in ("https", "http", "ssh") or not parts.hostname or parts.hostname.startswith("-"):
        raise RemoteRefused("bad_remote", "Only https:// and ssh addresses are allowed.")
    host = _host_port(parts.hostname, parts.port, scheme)
    allowed = host in settings.git_allowed_list or parts.hostname.lower() in settings.git_allowed_list
    if scheme == "http" and not allowed:
        raise RemoteRefused("plain_http", "Plain http is allowed only to the hosts the server's operator named.")
    if scheme in ("https", "http") and resolve:
        _refuse_internal(parts.hostname.lower(), settings, allowed)
    # The stored address keeps no user name nor password.
    netloc = parts.hostname + (f":{parts.port}" if parts.port else "")
    if scheme == "ssh" and parts.username:
        netloc = f"{parts.username}@{netloc}"
    return Remote(url=urlunsplit((scheme, netloc, parts.path, "", "")), scheme=scheme, host=host)


def with_token(remote: Remote, token: str | None) -> str:
    """The address one git call uses: an https remote with the token in it."""
    if not token or remote.scheme not in ("https", "http"):
        return remote.url
    parts = urlsplit(remote.url)
    return urlunsplit((parts.scheme, f"oauth2:{quote(token, safe='')}@{parts.netloc}", parts.path, "", ""))


def scrub(text: str, token: str | None) -> str:
    text = re.sub(r"://[^/@\s]*@", "://", text)
    if token:
        text = text.replace(token, "***").replace(quote(token, safe=""), "***")
    return text


class GitFailed(Exception):
    def __init__(self, message: str, stderr: str = ""):
        super().__init__(message)
        self.stderr = stderr


def run_git(args: list[str], settings: Settings, cwd: Path | None = None, token: str | None = None, ssh: bool = False, input_: bytes | None = None) -> str:
    """git with a hardened environment; its output, or `GitFailed` with the token scrubbed."""
    with tempfile.TemporaryDirectory(prefix="sd-git-home-") as home:
        env = {
            "PATH": os.environ.get("PATH", "/usr/bin:/bin"),
            "HOME": home,
            "GIT_TERMINAL_PROMPT": "0",
            "GIT_CONFIG_NOSYSTEM": "1",
            "GIT_CONFIG_GLOBAL": os.devnull,
            "GIT_ALLOW_PROTOCOL": "https:ssh" + (":file" if settings.git_allow_local_remotes else "") + (":http" if settings.git_allowed_list else ""),
            "GIT_LFS_SKIP_SMUDGE": "1",
            "GIT_SSH_COMMAND": "ssh -o BatchMode=yes -o StrictHostKeyChecking=accept-new",
            "LANG": "C",
        }
        config = ["-c", "credential.helper=", "-c", "http.followRedirects=false", "-c", "core.hooksPath=/dev/null", "-c", "protocol.version=2"]
        try:
            done = subprocess.run(["git", *config, *args], cwd=cwd, env=env, capture_output=True, timeout=settings.git_timeout_seconds, input=input_)
        except subprocess.TimeoutExpired:
            raise GitFailed("The remote did not answer in time.") from None
        except FileNotFoundError:
            raise GitFailed("git is not installed on the server.") from None
    if done.returncode != 0:
        stderr = scrub(done.stderr.decode(errors="replace"), token)
        raise GitFailed("The remote refused." if ssh else (stderr.strip().splitlines() or ["git failed"])[-1], stderr if not ssh else "")
    return done.stdout.decode(errors="replace")


def git_available() -> bool:
    try:
        return subprocess.run(["git", "--version"], capture_output=True, timeout=10).returncode == 0
    except (OSError, subprocess.TimeoutExpired):
        return False
