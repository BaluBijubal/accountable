"""The FastAPI app. `create_app(db_path)` builds one; `app` is the one uvicorn runs.

As it starts, it reads the mode: local mode (`ACCOUNTABLE_MODE=local`) uses the local SQLite
file, and the built app its settings, Postgres on Supabase included (RN8). Then it brings the
tables up to date with the migrations and, if the database had no tables, fills it with the
sample data (RN10). A path given to `create_app` is a SQLite file, whatever the mode.

It answers only requests addressed to this computer (127.0.0.1 or localhost) or, in the built
app on Render, to the service's own onrender.com address, so a web page can't reach it by
pointing a domain of its own at it (DNS rebinding). The built app also serves the built
frontend from `frontend/dist/`.

Errors come back in these shapes:
- no token, or one that fails its check, is 401, {"detail": "Sign in to continue"};
- a missing record is 404, {"detail": "Deal not found"};
- a failed check or a broken rule is 422, {"detail": [{"field": "value", "message": "Enter a value"}]};
- a database out of reach is 503, {"detail": "Accountable can't reach its database. Try again in a minute."}.
"""

from collections.abc import AsyncGenerator
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Any

from fastapi import FastAPI, HTTPException, Request, Response
from fastapi.exceptions import RequestValidationError
from fastapi.responses import FileResponse, JSONResponse
from sqlalchemy.exc import InterfaceError, OperationalError
from starlette.middleware.trustedhost import TrustedHostMiddleware
from starlette.staticfiles import StaticFiles
from starlette.types import Scope

from . import config, migrations, seed
from .db import make_engine
from .routers import include_routers
from .rules import NotFound, RuleError
from .schemas import Missing, ValidationErrors, message_for

ERRORS: dict[int | str, dict[str, Any]] = {404: {"model": Missing}, 422: {"model": ValidationErrors}}

UNREACHABLE = "Accountable can't reach its database. Try again in a minute."

# The built files' names change with their contents, so they can be kept for good.
FOREVER = "public, max-age=31536000, immutable"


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


def database_target(db_path: Path | str | None, settings: config.Settings | None) -> Path | str:
    if db_path is not None:
        return db_path
    if settings is not None:
        return settings.database_url
    return config.local_db_path()


class BuiltFiles(StaticFiles):
    """The built frontend's hashed files, cached for good."""

    async def get_response(self, path: str, scope: Scope) -> Response:
        response = await super().get_response(path, scope)
        if response.status_code == 200:
            response.headers["Cache-Control"] = FOREVER
        return response


def serve_frontend(app: FastAPI, dist: Path) -> None:
    """`/assets/` from the build, and `index.html` for every other address outside `/api`, so
    React Router handles the address (SH2). An unknown address under `/api` stays a 404."""
    app.mount("/assets", BuiltFiles(directory=dist / "assets", check_dir=False), name="assets")
    root = dist.resolve()

    @app.get("/{address:path}", include_in_schema=False)
    def frontend(address: str) -> Response:
        if address == "api" or address.startswith("api/"):
            raise HTTPException(status_code=404)
        file = (root / address).resolve()
        if address and file.is_file() and file.is_relative_to(root):
            return FileResponse(file)
        return FileResponse(root / "index.html", headers={"Cache-Control": "no-cache"})


def create_app(db_path: Path | str | None = None) -> FastAPI:
    @asynccontextmanager
    async def lifespan(app: FastAPI) -> AsyncGenerator[None]:
        local = config.is_local()
        settings = None if local else config.settings()
        engine = make_engine(database_target(db_path, settings))
        migrations.upgrade(engine, fill=seed.fill)
        app.state.engine = engine
        app.state.local = local
        app.state.settings = settings
        try:
            yield
        finally:
            engine.dispose()

    # FastAPI's pages describing the API stay in local mode. In the built app those addresses
    # show the sign-in screen like any other (SI1), and the API isn't described to the web.
    # `app.openapi()` still builds the description for `npm run types`.
    local = config.is_local()
    app = FastAPI(
        title="Accountable",
        version="0.1.0",
        description="The JSON API behind Accountable, a sales CRM that a small team shares on the web.",
        lifespan=lifespan,
        docs_url="/docs" if local else None,
        redoc_url="/redoc" if local else None,
        openapi_url="/openapi.json" if local else None,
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

    @app.exception_handler(OperationalError)
    @app.exception_handler(InterfaceError)
    async def database_out_of_reach(_: Request, __: Exception) -> JSONResponse:
        return JSONResponse(status_code=503, content={"detail": UNREACHABLE})

    app.add_middleware(TrustedHostMiddleware, allowed_hosts=config.allowed_hosts())

    include_routers(app, ERRORS)
    if not config.is_local():
        serve_frontend(app, config.DIST)
    return app


app = create_app()
