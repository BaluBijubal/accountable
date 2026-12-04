"""The sign-in's two routes: what the built app's sign-in needs, and who is signed in."""

from typing import Any

from fastapi import APIRouter, Request

from ..auth import remember
from ..schemas import AppConfig, Me
from . import SignedIn, WriteConn

# Needs no token: it holds only what every browser already has (SI1).
open_router = APIRouter(tags=["session"])
router = APIRouter(tags=["session"])


@open_router.get("/config", response_model=AppConfig)
def app_config(request: Request) -> dict[str, Any]:
    """Supabase's address and publishable key for the built app's sign-in. Null in local mode."""
    settings = request.app.state.settings
    if settings is None:
        return {"supabase_url": None, "supabase_publishable_key": None}
    return {"supabase_url": settings.supabase_url, "supabase_publishable_key": settings.supabase_publishable_key}


@router.get("/me", response_model=Me)
def me(person: SignedIn, conn: WriteConn) -> dict[str, str]:
    """The signed-in person, for the menu. It also brings their name and email in `people` up to date (PE1)."""
    remember(conn, person)
    return {"name": person.name, "email": person.email}
