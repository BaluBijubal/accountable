from typing import Any

from fastapi import APIRouter, Query, Response
from sqlalchemy import Select, delete, func, insert, select, update

from .. import clock
from ..auth import who_of, with_who
from ..db import activities, contacts, deals, organizations
from ..listing import contact_page, contact_select, deal_summary, in_order, options, to_contact
from ..rules import NotFound, RuleError
from ..schemas import (
    Contact,
    ContactCreate,
    ContactDetail,
    ContactImpact,
    ContactPage,
    ContactUpdate,
    Option,
    TimelinePage,
)
from ..stages import STAGES
from ..timeline import on_contact, timeline
from . import By, Conn, exists, must_exist

router = APIRouter(prefix="/contacts", tags=["contacts"])


def find_contact(conn: Conn, contact_id: int, query: Select) -> Any:
    row = conn.execute(query.where(contacts.c.id == contact_id)).mappings().first()
    if row is None:
        raise NotFound("Contact")
    return row


def read_contact(conn: Conn, contact_id: int) -> dict[str, Any]:
    return to_contact(find_contact(conn, contact_id, contact_select()))


def check_organization(conn: Conn, organization_id: int | None) -> None:
    if organization_id is not None and not exists(conn, organizations, organization_id):
        raise RuleError("organization_id", "That organization no longer exists")


@router.get("", response_model=ContactPage)
def list_contacts(
    conn: Conn, q: str = "", status: str = "", sort: str = "name", dir: str = Query("asc"), page: int = 1
) -> dict[str, Any]:
    return contact_page(conn, q, status or None, sort, dir, page)


@router.get("/options", response_model=list[Option])
def contact_options(conn: Conn, q: str = "", organization_id: int | None = None) -> list[dict[str, Any]]:
    extra = [contacts.c.organization_id == organization_id] if organization_id is not None else []
    return options(conn, contacts, q, *extra)


@router.post("", response_model=Contact, status_code=201)
def create_contact(body: ContactCreate, conn: Conn, by: By) -> dict[str, Any]:
    check_organization(conn, body.organization_id)
    now = clock.now()
    new_id = conn.execute(
        insert(contacts)
        .values(**body.model_dump(), created_at=now, updated_at=now, created_by=by, updated_by=by)
        .returning(contacts.c.id)
    ).scalar_one()
    return read_contact(conn, new_id)


@router.get("/{contact_id}", response_model=ContactDetail)
def get_contact(contact_id: int, conn: Conn) -> dict[str, Any]:
    row = find_contact(conn, contact_id, with_who(contact_select(), contacts))
    contact = to_contact(row) | who_of(row)
    today = clock.today()
    contact["deals"] = [
        deal_summary(r, today)
        for r in conn.execute(
            select(deals)
            .where(deals.c.contact_id == contact_id)
            .order_by(in_order(deals.c.stage, STAGES), deals.c.close_date.asc().nulls_last(), deals.c.id)
        ).mappings()
    ]
    return contact


@router.patch("/{contact_id}", response_model=Contact)
def update_contact(contact_id: int, body: ContactUpdate, conn: Conn, by: By) -> dict[str, Any]:
    read_contact(conn, contact_id)
    values = body.model_dump(exclude_unset=True)
    if "organization_id" in values:
        check_organization(conn, values["organization_id"])
    if values:
        conn.execute(
            update(contacts).where(contacts.c.id == contact_id).values(**values, updated_at=clock.now(), updated_by=by)
        )
    return read_contact(conn, contact_id)


@router.delete("/{contact_id}", status_code=204)
def delete_contact(contact_id: int, conn: Conn) -> Response:
    """Their deals are kept with no main contact. The activities logged on them are deleted (DE4)."""
    must_exist(conn, contacts, contact_id, "Contact")
    conn.execute(delete(contacts).where(contacts.c.id == contact_id))
    return Response(status_code=204)


@router.get("/{contact_id}/delete-impact", response_model=ContactImpact)
def contact_delete_impact(contact_id: int, conn: Conn) -> dict[str, int]:
    must_exist(conn, contacts, contact_id, "Contact")

    def count(table) -> int:
        return conn.execute(
            select(func.count()).select_from(table).where(table.c.contact_id == contact_id)
        ).scalar_one()

    return {"deals": count(deals), "activities": count(activities)}


@router.get("/{contact_id}/timeline", response_model=TimelinePage)
def contact_timeline(contact_id: int, conn: Conn, offset: int = 0) -> dict[str, Any]:
    must_exist(conn, contacts, contact_id, "Contact")
    return timeline(conn, on_contact(contact_id), offset)
