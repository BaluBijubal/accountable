"""The top bar's search (SH9): organizations, contacts and deals by any part of their name.

- Case is ignored, accented letters included (concern 15), and `%` and `_` match literally, as in
  the tables' search (`listing.py`).
- Names that start with the text come first, then the rest, each from A to Z, as in the pickers.
- At most 5 of each. Blank text finds nothing.
"""

from typing import Any

from sqlalchemy import Connection, Select, Table, case, select

from .db import contacts, deals, organizations
from .listing import escape_like, nocase

LIMIT = 5


def _found(conn: Connection, query: Select, table: Table, text: str) -> list[dict[str, Any]]:
    name = table.c.name
    escaped = escape_like(text)
    starts_first = case((name.ilike(f"{escaped}%", escape="\\"), 0), else_=1)
    query = (
        query.where(name.ilike(f"%{escaped}%", escape="\\"))
        .order_by(starts_first, nocase(name), table.c.id)
        .limit(LIMIT)
    )
    return [dict(r) for r in conn.execute(query).mappings()]


def search(conn: Connection, q: str) -> dict[str, list[dict[str, Any]]]:
    text = q.strip()
    if not text:
        return {"organizations": [], "contacts": [], "deals": []}
    organization_name = organizations.c.name.label("organization_name")
    with_contacts = contacts.outerjoin(organizations, contacts.c.organization_id == organizations.c.id)
    with_deals = deals.outerjoin(organizations, deals.c.organization_id == organizations.c.id)
    return {
        "organizations": _found(
            conn, select(organizations.c.id, organizations.c.name, organizations.c.industry), organizations, text
        ),
        "contacts": _found(
            conn,
            select(contacts.c.id, contacts.c.name, organization_name).select_from(with_contacts),
            contacts,
            text,
        ),
        "deals": _found(
            conn,
            select(deals.c.id, deals.c.name, organization_name, deals.c.stage).select_from(with_deals),
            deals,
            text,
        ),
    }
