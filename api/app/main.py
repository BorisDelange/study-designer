"""The application: its settings, database, middleware and routes, all under /api/v1."""

from __future__ import annotations

from pathlib import Path

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, RedirectResponse
from starlette.middleware.base import BaseHTTPMiddleware

from app.body_limit import BodyLimit
from app.config import Settings
from app.db import make_engine, make_sessions
from app.migrations import upgrade
from app.routes import auth, dictionaries, files, git, health, libraries, protocols, setup, users, vocabularies

API_PATH = "/api/v1"


def create_app(settings: Settings | None = None) -> FastAPI:
    settings = settings or Settings()
    problems = settings.problems()
    if problems:
        raise SystemExit("Study Designer's server cannot start:\n- " + "\n- ".join(problems))
    from app import trusted_header

    problem = trusted_header.configuration_error(settings)
    if problem:
        raise SystemExit(f"Study Designer's server cannot start: {problem}")
    settings.data_dir.mkdir(parents=True, exist_ok=True)
    engine = make_engine(settings.resolved_database_url)
    upgrade(engine)

    base = settings.base_path.strip().rstrip("/") if settings.static_dir else ""
    api_prefix = f"{base}{API_PATH}"
    app = FastAPI(title="Study Designer API", docs_url=f"{api_prefix}/docs", openapi_url=f"{api_prefix}/openapi.json", redoc_url=None)
    app.state.settings = settings
    app.state.engine = engine
    app.state.sessions = make_sessions(engine)

    for router in (health.router, setup.router, auth.router, users.router, protocols.router, git.router, libraries.router, files.router, vocabularies.router, dictionaries.router):
        app.include_router(router, prefix=api_prefix)

    def limit_for(path: str) -> int:
        if path.startswith((f"{api_prefix}/auth", f"{api_prefix}/setup")):
            return settings.auth_body_kb * 1024
        if path.startswith(f"{api_prefix}/files"):
            return settings.max_file_mb * 1024 * 1024
        if path.startswith(f"{api_prefix}/vocabularies/uploads"):
            return settings.max_chunk_mb * 1024 * 1024
        return settings.max_body_mb * 1024 * 1024

    async def api_headers(request, call_next):
        response = await call_next(request)
        if request.url.path.startswith(api_prefix):
            response.headers.setdefault("Cache-Control", "no-store")
            response.headers.setdefault("X-Content-Type-Options", "nosniff")
        return response

    app.add_middleware(BaseHTTPMiddleware, dispatch=api_headers)
    app.add_middleware(BodyLimit, limit_for=limit_for)
    if settings.cors_list:
        app.add_middleware(
            CORSMiddleware,
            allow_origins=settings.cors_list,
            allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE"],
            allow_headers=["Authorization", "Content-Type"],
            expose_headers=["X-SD-Content-Type"],
        )
    if settings.static_dir:
        _serve_site(app, Path(settings.static_dir), base)
    return app


def _serve_site(app: FastAPI, root: Path, base: str = "") -> None:
    """The built site beside the API, as nginx would serve it: a folder's index.html, the 404 page.
    Under a base path (SD_BASE_PATH, the site built with the same BASE_PATH), the site answers
    only below it, and the bare base sends to it with its slash."""
    root = root.resolve()

    def page(path: str):
        target = (root / path).resolve()
        if root not in target.parents and target != root:
            return FileResponse(root / "404.html", status_code=404)
        if target.is_dir():
            target = target / "index.html"
        elif not target.exists() and target.with_suffix(".html").exists():
            target = target.with_suffix(".html")
        if not target.is_file():
            return FileResponse(root / "404.html", status_code=404)
        return FileResponse(target)

    if not base:
        app.get("/{path:path}", include_in_schema=False)(page)
        return

    @app.get(base, include_in_schema=False)
    def bare():
        return RedirectResponse(f"{base}/", status_code=308)

    @app.get(base + "/{path:path}", include_in_schema=False)
    def below(path: str):
        return page(path)

    @app.get("/{path:path}", include_in_schema=False)
    def outside(path: str):
        return FileResponse(root / "404.html", status_code=404)


def app_factory() -> FastAPI:
    """For uvicorn: `uvicorn app.main:app_factory --factory`."""
    return create_app()
