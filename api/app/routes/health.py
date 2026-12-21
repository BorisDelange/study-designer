from fastapi import APIRouter, Request

from app.version import API_VERSION

router = APIRouter(tags=["health"])


@router.get("/health")
def health(request: Request) -> dict:
    """Whether the server answers, its version and the site's (for the footer and the probes)."""
    settings = request.app.state.settings
    return {"status": "ok", "version": API_VERSION, "site_version": settings.site_version or None}
