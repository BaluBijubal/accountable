from typing import Any

from fastapi import APIRouter, Query, Response
from sqlalchemy import Select, delete, func, select

from .. import rules
from ..auth import who_of, with_who
from ..db import activities, deals, organizations
from ..listing import deal_page, deal_select, to_deal
from ..rules import NotFound, RuleError
from ..schemas import (
    Deal,
    DealCreate,
    DealDetail,
    DealImpact,
    DealPage,
    DealUpdate,
    MoveRequest,
    MoveResult,
    TimelinePage,
)
from ..timeline import on_deal, timeline
from . import By, Conn, exists, must_exist

router = APIRouter(prefix="/deals", tags=["deals"])


def find_deal(conn: Conn, deal_id: int, query: Select) -> Any:
    row = conn.execute(query.where(deals.c.id == deal_id)).mappings().first()
    if row is None:
        raise NotFound("Deal")
    return row


def read_deal(conn: Conn, deal_id: int) -> dict[str, Any]:
    return to_deal(find_deal(conn, deal_id, deal_select()))


def check_organization(conn: Conn, organization_id: int | None) -> None:
    if organization_id is not None and not exists(conn, organizations, organization_id):
        raise RuleError("organization_id", "That organization no longer exists")


@router.get("", response_model=DealPage)
def list_deals(
    conn: Conn, q: str = "", sort: str = "close_date", dir: str = Query("asc"), page: int = 1
) -> dict[str, Any]:
    return deal_page(conn, q, sort, dir, page)


@router.post("", response_model=Deal, status_code=201)
def create_deal(body: DealCreate, conn: Conn, by: By) -> dict[str, Any]:
    """A new deal needs a name, an organization and a value. It goes to the top of its column (ST5)."""
    check_organization(conn, body.organization_id)
    deal_id, _ = rules.create_deal(conn, body.model_dump(), by=by)
    return read_deal(conn, deal_id)


@router.get("/{deal_id}", response_model=DealDetail)
def get_deal(deal_id: int, conn: Conn) -> dict[str, Any]:
    row = find_deal(conn, deal_id, with_who(deal_select(), deals))
    return to_deal(row) | who_of(row)


@router.patch("/{deal_id}", response_model=Deal)
def update_deal(deal_id: int, body: DealUpdate, conn: Conn, by: By) -> dict[str, Any]:
    """A stage change applies the stage rules and puts the deal at the top of its new column."""
    current = read_deal(conn, deal_id)
    values = body.model_dump(exclude_unset=True)
    if "organization_id" in values:
        if values["organization_id"] is None and current["organization_id"] is not None:
            # Only a deal that has already lost its organization can be saved without one (FM5).
            raise RuleError("organization_id", "Choose an organization")
        check_organization(conn, values["organization_id"])
    rules.update_deal(conn, deal_id, values, by=by)
    return read_deal(conn, deal_id)


@router.post("/{deal_id}/move", response_model=MoveResult)
def move_deal(deal_id: int, body: MoveRequest, conn: Conn, by: By) -> dict[str, Any]:
    """A drop on the board. `after_id` is the card above, or empty for the top of the column."""
    changes = rules.move_deal(conn, deal_id, body.stage, body.after_id, by=by)
    return {"deal": read_deal(conn, deal_id), "changes": changes.as_dict()}


@router.delete("/{deal_id}", status_code=204)
def delete_deal(deal_id: int, conn: Conn) -> Response:
    """Its activities are deleted with it (DE4)."""
    must_exist(conn, deals, deal_id, "Deal")
    conn.execute(delete(deals).where(deals.c.id == deal_id))
    return Response(status_code=204)


@router.get("/{deal_id}/delete-impact", response_model=DealImpact)
def deal_delete_impact(deal_id: int, conn: Conn) -> dict[str, int]:
    must_exist(conn, deals, deal_id, "Deal")
    count = conn.execute(
        select(func.count()).select_from(activities).where(activities.c.deal_id == deal_id)
    ).scalar_one()
    return {"activities": count}


@router.get("/{deal_id}/timeline", response_model=TimelinePage)
def deal_timeline(deal_id: int, conn: Conn, offset: int = 0) -> dict[str, Any]:
    must_exist(conn, deals, deal_id, "Deal")
    return timeline(conn, on_deal(deal_id), offset)
