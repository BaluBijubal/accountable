from typing import Any

from fastapi import APIRouter

from ..dashboard import dashboard
from ..schemas import Dashboard
from . import Conn

router = APIRouter(tags=["dashboard"])


@router.get("/dashboard", response_model=Dashboard)
def get_dashboard(conn: Conn) -> dict[str, Any]:
    return dashboard(conn)
