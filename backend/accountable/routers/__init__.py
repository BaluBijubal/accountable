"""Thin HTTP layers over the backend's modules. Each request runs in one transaction.

Every router but health and config needs a signed-in person's token (SI1). An endpoint that
changes a record takes `By`, the signed-in person's id, and records it as who added or last
changed what it writes (PE2).
"""

from collections.abc import Iterator
from typing import Annotated, Any

from fastapi import Depends, FastAPI, Request
from sqlalchemy import Connection, func, select

from ..auth import Person, current_person, remember
from ..db import transaction
from ..rules import NotFound
from ..schemas import Missing


def _transaction(request: Request, write: bool) -> Iterator[Connection]:
    with transaction(request.app.state.engine, write=write) as conn:
        yield conn


def get_conn(request: Request) -> Iterator[Connection]:
    """One transaction per request, committed before the reply is sent (RN3).

    Reads use a plain BEGIN. Changes take the write lock up front (BEGIN IMMEDIATE on SQLite, an
    advisory lock on Postgres), so while `npm run seed` is resetting the data they wait for it
    rather than fail, and on Postgres they run one at a time.
    """
    yield from _transaction(request, write=request.method not in ("GET", "HEAD", "OPTIONS"))


def get_write_conn(request: Request) -> Iterator[Connection]:
    """A transaction that takes the write lock even on a GET, for a read that may write."""
    yield from _transaction(request, write=True)


# scope="function" closes the transaction as soon as the endpoint returns, before the reply.
Conn = Annotated[Connection, Depends(get_conn, scope="function")]
WriteConn = Annotated[Connection, Depends(get_write_conn, scope="function")]

SignedIn = Annotated[Person, Depends(current_person)]


def get_by(person: SignedIn, conn: Conn) -> str:
    """The signed-in person's id, once they're in `people`, in the request's own transaction."""
    remember(conn, person)
    return person.id


By = Annotated[str, Depends(get_by)]


def exists(conn: Connection, table, record_id: int) -> bool:
    return conn.execute(select(func.count()).select_from(table).where(table.c.id == record_id)).scalar_one() > 0


def must_exist(conn: Connection, table, record_id: int, what: str) -> None:
    if not exists(conn, table, record_id):
        raise NotFound(what)


def include_routers(app: FastAPI, responses: dict[int | str, dict[str, Any]]) -> None:
    """Every router under /api: health and config with no token, and the rest only with one."""
    from . import activities, contacts, dashboard, deals, health, organizations, pipeline, search, session

    app.include_router(health.router, prefix="/api")
    app.include_router(session.open_router, prefix="/api")
    signed_in = {**responses, 401: {"model": Missing}}
    for module in (session, organizations, contacts, deals, activities, pipeline, dashboard, search):
        app.include_router(module.router, prefix="/api", responses=signed_in, dependencies=[Depends(current_person)])
