from typing import Any

from fastapi import APIRouter

from ..schemas import SearchResults
from ..search import search
from . import Conn

router = APIRouter(tags=["search"])


@router.get("/search", response_model=SearchResults)
def get_search(conn: Conn, q: str = "") -> dict[str, Any]:
    """The top bar's search (SH9): up to 5 of each kind whose name holds `q`, ignoring case."""
    return search(conn, q)
