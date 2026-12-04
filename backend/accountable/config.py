"""The mode, the local database's path and the built app's settings.

`ACCOUNTABLE_MODE=local`, as `npm run dev` and the tests set it, gives SQLite and the stand-in
sign-in, and never reads Supabase's settings. Without it, Accountable is the built app, which
needs its three settings (RN8). Only the app's lifespan reads them, so importing the app, as
`openapi.py` and the tests do, needs none.
"""

import os
from dataclasses import dataclass
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[2]
DEFAULT_DB = REPO_ROOT / "data" / "accountable.db"
DIST = REPO_ROOT / "frontend" / "dist"

# The host names a request may be addressed to. The port doesn't count.
THIS_COMPUTER = ["127.0.0.1", "localhost"]


class MissingSetting(Exception):
    """The built app can't start without one of its settings."""


@dataclass(frozen=True)
class Settings:
    database_url: str
    supabase_url: str
    supabase_publishable_key: str


def is_local() -> bool:
    return os.environ.get("ACCOUNTABLE_MODE") == "local"


def local_db_path() -> Path:
    """ACCOUNTABLE_DB, as the tests set it, or else <repo>/data/accountable.db."""
    path = Path(os.environ.get("ACCOUNTABLE_DB") or DEFAULT_DB)
    path.parent.mkdir(parents=True, exist_ok=True)
    return path


def _required(name: str) -> str:
    value = os.environ.get(name, "").strip()
    if not value:
        raise MissingSetting(f"{name} isn't set. Add it to .env, or on Render to the service's settings.")
    return value


def settings() -> Settings:
    """The built app's settings, from its environment. Raises MissingSetting, naming the first missing one."""
    return Settings(
        database_url=_required("DATABASE_URL"),
        supabase_url=_required("SUPABASE_URL").rstrip("/"),
        supabase_publishable_key=_required("SUPABASE_PUBLISHABLE_KEY"),
    )


def allowed_hosts() -> list[str]:
    """This computer, plus the service's own onrender.com address outside local mode."""
    render = os.environ.get("RENDER_EXTERNAL_HOSTNAME", "").strip()
    if render and not is_local():
        return [*THIS_COMPUTER, render]
    return list(THIS_COMPUTER)
