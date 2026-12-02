"""The FastAPI app. `create_app(db_path)` builds one; `app` is the one uvicorn runs.

On startup it creates the tables and, if the database file is new, fills it with the sample data.

It answers only requests addressed to this computer (127.0.0.1 or localhost), so a web page
can't reach it by pointing a domain of its own at 127.0.0.1 (DNS rebinding).

Errors come back in two shapes:
- a missing record is 404, {"detail": "Deal not found"};
- a failed check or a broken rule is 422, {"detail": [{"field": "value", "message": "Enter a value"}]}.
"""

from collections.abc import AsyncGenerator
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Any

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.middleware.trustedhost import TrustedHostMiddleware

from . import config, seed
from .db import create_tables, make_engine
from .routers import activities, contacts, dashboard, deals, health, organizations, pipeline
from .rules import NotFound, RuleError
from .schemas import Missing, ValidationErrors, message_for

ERRORS: dict[int | str, dict[str, Any]] = {404: {"model": Missing}, 422: {"model": ValidationErrors}}

# The host names a request may be addressed to. The port doesn't count.
ALLOWED_HOSTS = ["127.0.0.1", "localhost"]


def field_errors(error: RequestValidationError) -> list[dict[str, str]]:
    """Pydantic's errors as one plain-English message per field."""
    out: dict[str, str] = {}
    for item in error.errors():
        location = [str(part) for part in item.get("loc", ())]
        if location and location[0] in ("body", "query", "path"):
            location = location[1:]
        field = location[0] if location else "request"
        out.setdefault(field, message_for(field, item.get("type", ""), item.get("input")))
    return [{"field": field, "message": message} for field, message in out.items()]


def create_app(db_path: Path | str | None = None) -> FastAPI:
    @asynccontextmanager
    async def lifespan(app: FastAPI) -> AsyncGenerator[None]:
        engine = make_engine(db_path or config.db_path())
        if create_tables(engine):
            seed.load(engine)
        app.state.engine = engine
        try:
            yield
        finally:
            engine.dispose()

    app = FastAPI(
        title="Accountable",
        version="0.1.0",
        description="The JSON API behind Accountable, a sales CRM that runs on your own computer.",
        lifespan=lifespan,
    )

    @app.exception_handler(NotFound)
    async def not_found(_: Request, error: NotFound) -> JSONResponse:
        return JSONResponse(status_code=404, content={"detail": error.detail})

    @app.exception_handler(RuleError)
    async def broken_rule(_: Request, error: RuleError) -> JSONResponse:
        return JSONResponse(status_code=422, content={"detail": [{"field": error.field, "message": error.message}]})

    @app.exception_handler(RequestValidationError)
    async def failed_check(_: Request, error: RequestValidationError) -> JSONResponse:
        return JSONResponse(status_code=422, content={"detail": field_errors(error)})

    app.add_middleware(TrustedHostMiddleware, allowed_hosts=ALLOWED_HOSTS)

    app.include_router(health.router, prefix="/api")
    for router in (organizations, contacts, deals, activities, pipeline, dashboard):
        app.include_router(router.router, prefix="/api", responses=ERRORS)
    return app


app = create_app()
