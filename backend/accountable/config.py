"""Where the database lives: ACCOUNTABLE_DB, or else <repo>/data/accountable.db."""

import os
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[2]
DEFAULT_DB = REPO_ROOT / "data" / "accountable.db"


def db_path() -> Path:
    path = Path(os.environ.get("ACCOUNTABLE_DB") or DEFAULT_DB)
    path.parent.mkdir(parents=True, exist_ok=True)
    return path
