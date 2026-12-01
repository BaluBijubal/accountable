"""Thin HTTP layers over the backend's modules. Each request runs in one transaction."""

from collections.abc import Iterator
from typing import Annotated

from fastapi import Depends, Request
from sqlalchemy import Connection, func, select

from ..db import transaction
from ..rules import NotFound


def get_conn(request: Request) -> Iterator[Connection]:
    """One transaction per request, committed before the reply is sent (RN3).

    Reads use a plain BEGIN. Changes take the write lock up front with BEGIN IMMEDIATE, so
    while `npm run seed` is resetting the data they wait for it rather than fail.
    """
    write = request.method not in ("GET", "HEAD", "OPTIONS")
    with transaction(request.app.state.engine, write=write) as conn:
        yield conn


# scope="function" closes the transaction as soon as the endpoint returns, before the reply.
Conn = Annotated[Connection, Depends(get_conn, scope="function")]


def exists(conn: Connection, table, record_id: int) -> bool:
    return conn.execute(select(func.count()).select_from(table).where(table.c.id == record_id)).scalar_one() > 0


def must_exist(conn: Connection, table, record_id: int, what: str) -> None:
    if not exists(conn, table, record_id):
        raise NotFound(what)
