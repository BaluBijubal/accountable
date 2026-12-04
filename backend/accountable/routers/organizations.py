from typing import Any

from fastapi import APIRouter, Query, Response
from sqlalchemy import Select, delete, func, insert, select, update

from .. import clock
from ..auth import with_who
from ..db import contacts, deals, organizations
from ..listing import deal_summary, in_order, nocase, options, organization_page
from ..rules import NotFound
from ..schemas import (
    Option,
    Organization,
    OrganizationCreate,
    OrganizationDetail,
    OrganizationImpact,
    OrganizationPage,
    OrganizationUpdate,
    TimelinePage,
)
from ..stages import OPEN_STAGES, STAGES
from ..timeline import on_organization, timeline
from . import By, Conn, must_exist

router = APIRouter(prefix="/organizations", tags=["organizations"])


def find_organization(conn: Conn, organization_id: int, query: Select) -> Any:
    row = conn.execute(query.where(organizations.c.id == organization_id)).mappings().first()
    if row is None:
        raise NotFound("Organization")
    return row


def read_organization(conn: Conn, organization_id: int) -> dict[str, Any]:
    return dict(find_organization(conn, organization_id, select(organizations)))


@router.get("", response_model=OrganizationPage)
def list_organizations(
    conn: Conn, q: str = "", sort: str = "name", dir: str = Query("asc"), page: int = 1
) -> dict[str, Any]:
    return organization_page(conn, q, sort, dir, page)


@router.get("/options", response_model=list[Option])
def organization_options(conn: Conn, q: str = "") -> list[dict[str, Any]]:
    return options(conn, organizations, q)


@router.get("/industries", response_model=list[str])
def industries(conn: Conn) -> list[str]:
    """The industries already in use, for the form's suggestions (FM2)."""
    rows = conn.execute(
        select(organizations.c.industry)
        .where(organizations.c.industry.is_not(None))
        .group_by(organizations.c.industry)
        .order_by(nocase(organizations.c.industry))
    )
    return [r.industry for r in rows]


@router.post("", response_model=Organization, status_code=201)
def create_organization(body: OrganizationCreate, conn: Conn, by: By) -> dict[str, Any]:
    now = clock.now()
    new_id = conn.execute(
        insert(organizations)
        .values(**body.model_dump(), created_at=now, updated_at=now, created_by=by, updated_by=by)
        .returning(organizations.c.id)
    ).scalar_one()
    return read_organization(conn, new_id)


@router.get("/{organization_id}", response_model=OrganizationDetail)
def get_organization(organization_id: int, conn: Conn) -> dict[str, Any]:
    org = dict(find_organization(conn, organization_id, with_who(select(organizations), organizations)))
    today = clock.today()
    figures = conn.execute(
        select(
            func.count().filter(deals.c.stage.in_(OPEN_STAGES)),
            func.coalesce(func.sum(deals.c.value).filter(deals.c.stage.in_(OPEN_STAGES)), 0),
            func.coalesce(func.sum(deals.c.value).filter(deals.c.stage == "won"), 0),
        ).where(deals.c.organization_id == organization_id)
    ).one()
    org["open_count"], org["open_value"], org["won_value"] = figures
    org["contacts"] = [
        dict(r)
        for r in conn.execute(
            select(contacts.c.id, contacts.c.name, contacts.c.job_title, contacts.c.status)
            .where(contacts.c.organization_id == organization_id)
            .order_by(nocase(contacts.c.name), contacts.c.id)
        ).mappings()
    ]
    org["deals"] = [
        deal_summary(r, today)
        for r in conn.execute(
            select(deals)
            .where(deals.c.organization_id == organization_id)
            .order_by(in_order(deals.c.stage, STAGES), deals.c.close_date.asc().nulls_last(), deals.c.id)
        ).mappings()
    ]
    return org


@router.patch("/{organization_id}", response_model=Organization)
def update_organization(organization_id: int, body: OrganizationUpdate, conn: Conn, by: By) -> dict[str, Any]:
    read_organization(conn, organization_id)
    values = body.model_dump(exclude_unset=True)
    if values:
        conn.execute(
            update(organizations)
            .where(organizations.c.id == organization_id)
            .values(**values, updated_at=clock.now(), updated_by=by)
        )
    return read_organization(conn, organization_id)


@router.delete("/{organization_id}", status_code=204)
def delete_organization(organization_id: int, conn: Conn) -> Response:
    """Its contacts and deals are kept, with no organization (DE4)."""
    must_exist(conn, organizations, organization_id, "Organization")
    conn.execute(delete(organizations).where(organizations.c.id == organization_id))
    return Response(status_code=204)


@router.get("/{organization_id}/delete-impact", response_model=OrganizationImpact)
def organization_delete_impact(organization_id: int, conn: Conn) -> dict[str, int]:
    must_exist(conn, organizations, organization_id, "Organization")
    count = lambda table: conn.execute(
        select(func.count()).select_from(table).where(table.c.organization_id == organization_id)
    ).scalar_one()
    return {"contacts": count(contacts), "deals": count(deals)}


@router.get("/{organization_id}/timeline", response_model=TimelinePage)
def organization_timeline(organization_id: int, conn: Conn, offset: int = 0) -> dict[str, Any]:
    must_exist(conn, organizations, organization_id, "Organization")
    return timeline(conn, on_organization(organization_id), offset)
