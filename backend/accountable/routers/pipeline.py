from typing import Any

from fastapi import APIRouter

from ..pipeline import pipeline
from ..schemas import Pipeline
from . import Conn

router = APIRouter(tags=["pipeline"])


@router.get("/pipeline", response_model=Pipeline)
def get_pipeline(conn: Conn) -> dict[str, Any]:
    return pipeline(conn)
