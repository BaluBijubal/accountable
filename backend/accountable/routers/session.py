"""The sign-in's two routes: what the built app's sign-in needs, and who is signed in."""

from typing import Any

from fastapi import APIRouter, Request

from .. import clock
from ..auth import remember
from ..schemas import AppConfig, Me
from . import SignedIn, WriteConn

# Needs no token: it holds only what every browser already has (SI1).
open_router = APIRouter(tags=["session"])
router = APIRouter(tags=["session"])


@open_router.get("/config", response_model=AppConfig)
def app_config(request: Request) -> dict[str, Any]:
    """Supabase's address and publishable key for the built app's sign-in, null in local mode, and
    how far the team's clock is ahead of UTC."""
    settings = request.app.state.settings
    sign_in = (
        {"supabase_url": None, "supabase_publishable_key": None}
        if settings is None
        else {"supabase_url": settings.supabase_url, "supabase_publishable_key": settings.supabase_publishable_key}
    )
    return sign_in | {"utc_offset": clock.utc_offset()}


@router.get("/me", response_model=Me)
def me(person: SignedIn, conn: WriteConn) -> dict[str, str]:
    """The signed-in person, for the menu. It also brings their name and email in `people` up to date (PE1)."""
    remember(conn, person)
    return {"name": person.name, "email": person.email}
