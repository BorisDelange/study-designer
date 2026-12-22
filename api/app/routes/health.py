from fastapi import APIRouter, Request

from app.git_remote import git_available
from app.version import API_VERSION

router = APIRouter(tags=["health"])


@router.get("/health")
def health(request: Request) -> dict:
    """Whether the server answers, its version and the site's (for the footer and the probes), and
    whether it can version with git (turned on, and git installed)."""
    settings = request.app.state.settings
    return {
        "status": "ok",
        "version": API_VERSION,
        "site_version": settings.site_version or None,
        "git": settings.git_enabled and git_available(),
    }
