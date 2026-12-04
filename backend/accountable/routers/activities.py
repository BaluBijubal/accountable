from typing import Any

from fastapi import APIRouter, Response
from sqlalchemy import delete, insert, select, update

from .. import clock, rules
from ..db import activities, contacts, deals
from ..rules import NotFound, RuleError
from ..schemas import Activity, ActivityCreate, ActivityUpdate
from ..timeline import activity_select, to_activity
from . import By, Conn, exists

router = APIRouter(prefix="/activities", tags=["activities"])


def read_activity(conn: Conn, activity_id: int) -> dict[str, Any]:
    row = conn.execute(activity_select().where(activities.c.id == activity_id)).mappings().first()
    if row is None:
        raise NotFound("Activity")
    return to_activity(row)


def local(moment):
    """Times are local to the computer and stored without a time zone, to the second."""
    return moment.replace(tzinfo=None, microsecond=0)


@router.post("", response_model=Activity, status_code=201)
def log_activity(body: ActivityCreate, conn: Conn, by: By) -> dict[str, Any]:
    """Logging one needs a description and exactly one of contact and deal. When starts at now."""
    values = body.model_dump()
    rules.check_activity(values)
    if values["contact_id"] is not None and not exists(conn, contacts, values["contact_id"]):
        raise RuleError("contact_id", "That contact no longer exists")
    if values["deal_id"] is not None and not exists(conn, deals, values["deal_id"]):
        raise RuleError("deal_id", "That deal no longer exists")
    now = clock.now()
    values["occurred_at"] = local(values["occurred_at"] or now)
    new_id = conn.execute(
        insert(activities)
        .values(**values, kind="logged", created_at=now, updated_at=now, created_by=by, updated_by=by)
        .returning(activities.c.id)
    ).scalar_one()
    return read_activity(conn, new_id)


@router.patch("/{activity_id}", response_model=Activity)
def update_activity(activity_id: int, body: ActivityUpdate, conn: Conn, by: By) -> dict[str, Any]:
    """Ticking Done is a PATCH. Clearing the follow-up date clears Done. The kind never changes."""
    current = conn.execute(select(activities).where(activities.c.id == activity_id)).mappings().first()
    if current is None:
        raise NotFound("Activity")
    values = body.model_dump(exclude_unset=True)
    if "follow_up_date" in values and values["follow_up_date"] is None:
        values["done"] = False
    if "occurred_at" in values:
        values["occurred_at"] = local(values["occurred_at"])
    rules.check_activity(dict(current, **values))
    if values:
        conn.execute(
            update(activities)
            .where(activities.c.id == activity_id)
            .values(**values, updated_at=clock.now(), updated_by=by)
        )
    return read_activity(conn, activity_id)


@router.delete("/{activity_id}", status_code=204)
def delete_activity(activity_id: int, conn: Conn) -> Response:
    if conn.execute(delete(activities).where(activities.c.id == activity_id)).rowcount == 0:
        raise NotFound("Activity")
    return Response(status_code=204)
