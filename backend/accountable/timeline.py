"""The three timeline queries (AC3), 50 entries at a time, newest first.

- A deal: the entries logged on it.
- A contact: the entries logged on them, plus those on deals where they're now the main contact.
- An organization: the entries on its current contacts and on its current deals.

Each entry appears once, and names the record it was logged on and who added it (AC2, PE3).
"""

from typing import Any

from sqlalchemy import ColumnElement, Connection, Select, or_, select

from .auth import name_of
from .db import activities, contacts, deals, people

PAGE = 50


def activity_select() -> Select:
    on_contact = contacts.alias("on_contact")
    on_deal = deals.alias("on_deal")
    adder = people.alias("adder")
    joined = (
        activities.outerjoin(on_contact, activities.c.contact_id == on_contact.c.id)
        .outerjoin(on_deal, activities.c.deal_id == on_deal.c.id)
        .outerjoin(adder, activities.c.created_by == adder.c.id)
    )
    return select(
        activities,
        on_contact.c.name.label("contact_name"),
        on_deal.c.name.label("deal_name"),
        name_of(adder).label("added_by"),
    ).select_from(joined)


def record_of(row: Any) -> dict[str, Any]:
    if row["deal_id"] is not None:
        return {"kind": "deal", "id": row["deal_id"], "name": row["deal_name"]}
    return {"kind": "contact", "id": row["contact_id"], "name": row["contact_name"]}


def to_activity(row: Any) -> dict[str, Any]:
    out = {
        key: row[key]
        for key in (
            "id",
            "type",
            "kind",
            "description",
            "occurred_at",
            "follow_up_date",
            "done",
            "contact_id",
            "deal_id",
            "added_by",
            "created_at",
            "updated_at",
        )
    }
    out["record"] = record_of(row)
    return out


def newest_first(query: Select) -> Select:
    return query.order_by(activities.c.occurred_at.desc(), activities.c.id.desc())


def on_deal(deal_id: int) -> ColumnElement[bool]:
    return activities.c.deal_id == deal_id


def on_contact(contact_id: int) -> ColumnElement[bool]:
    their_deals = select(deals.c.id).where(deals.c.contact_id == contact_id)
    return or_(activities.c.contact_id == contact_id, activities.c.deal_id.in_(their_deals))


def on_organization(organization_id: int) -> ColumnElement[bool]:
    its_contacts = select(contacts.c.id).where(contacts.c.organization_id == organization_id)
    its_deals = select(deals.c.id).where(deals.c.organization_id == organization_id)
    return or_(activities.c.contact_id.in_(its_contacts), activities.c.deal_id.in_(its_deals))


def timeline(conn: Connection, where: ColumnElement[bool], offset: int = 0) -> dict[str, Any]:
    offset = max(0, offset)
    query = newest_first(activity_select().where(where)).limit(PAGE + 1).offset(offset)
    rows = conn.execute(query).mappings().all()
    return {"items": [to_activity(r) for r in rows[:PAGE]], "has_more": len(rows) > PAGE}
