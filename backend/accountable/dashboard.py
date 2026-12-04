"""Every dashboard figure, in one reply (DB1 to DB6).

Months are grouped by date ranges, from the first of each month to the first of the next,
not with SQLite's date functions, so the same queries run on Postgres.
"""

from datetime import datetime, time, timedelta
from itertools import pairwise
from typing import Any

from sqlalchemy import Connection, and_, func, select

from . import clock
from .db import activities, deals
from .rules import expected_revenue
from .stages import OPEN_STAGES, PROGRESS
from .timeline import activity_select, newest_first, record_of

RECENT = 10


def share(value: int, before: int) -> int | None:
    """The whole percentage `value` is of `before`, rounded half up."""
    if before <= 0:
        return None
    return (200 * value + before) // (2 * before)


def open_pipeline(conn: Connection) -> dict[str, Any]:
    rows = conn.execute(
        select(deals.c.stage, deals.c.value, deals.c.probability).where(deals.c.stage.in_(OPEN_STAGES))
    ).all()
    by_stage: dict[str, dict[str, Any]] = {stage: {"stage": stage, "count": 0, "value": 0} for stage in OPEN_STAGES}
    expected = 0
    for stage, value, probability in rows:
        by_stage[stage]["count"] += 1
        by_stage[stage]["value"] += value
        expected += expected_revenue(value, probability)
    return {
        "count": len(rows),
        "value": sum(s["value"] for s in by_stage.values()),
        "expected": expected,
        "by_stage": list(by_stage.values()),
    }


def months(conn: Connection) -> list[dict[str, Any]]:
    """Revenue won and deals won in each of the last 12 months, oldest first."""
    today = clock.today()
    starts = [clock.month_start(today, back) for back in range(11, -1, -1)]
    ends = starts[1:] + [clock.month_start(today, -1)]
    rows = conn.execute(
        select(deals.c.close_date, deals.c.value).where(
            deals.c.stage == "won", deals.c.close_date >= starts[0], deals.c.close_date < ends[-1]
        )
    ).all()
    out = []
    for start, end in zip(starts, ends):
        won = [value for closed, value in rows if start <= closed < end]
        out.append({"month": start.strftime("%Y-%m"), "revenue": sum(won), "deals": len(won)})
    return out


def funnel(conn: Connection) -> list[dict[str, Any]]:
    """For deals created in the last 12 months: how many reached at least each stage, and their value."""
    since = datetime.combine(clock.month_start(clock.today(), 11), time())
    rows = conn.execute(
        select(deals.c.furthest_stage, func.count(), func.coalesce(func.sum(deals.c.value), 0))
        .where(deals.c.created_at >= since)
        .group_by(deals.c.furthest_stage)
    ).all()
    reached = {stage: (count, value) for stage, count, value in rows}
    out: list[dict[str, Any]] = []
    count = value = 0
    for stage in reversed(PROGRESS):
        stage_count, stage_value = reached.get(stage, (0, 0))
        count += stage_count
        value += stage_value
        out.append({"stage": stage, "count": count, "value": value, "share": None})
    out.reverse()
    for before, step in pairwise(out):
        step["share"] = share(step["value"], before["value"])
    return out


def follow_ups(conn: Connection) -> dict[str, list[dict[str, Any]]]:
    """Overdue oldest first; upcoming (today to 7 days ahead) soonest first. Done ones are left out."""
    today = clock.today()
    base = activity_select().where(activities.c.done.is_(False), activities.c.follow_up_date.is_not(None))
    overdue = base.where(activities.c.follow_up_date < today)
    upcoming = base.where(
        and_(activities.c.follow_up_date >= today, activities.c.follow_up_date <= today + timedelta(days=7))
    )

    def rows(query) -> list[dict[str, Any]]:
        query = query.order_by(activities.c.follow_up_date, activities.c.occurred_at, activities.c.id)
        return [
            {
                "id": r["id"],
                "description": r["description"],
                "follow_up_date": r["follow_up_date"],
                "record": record_of(r),
            }
            for r in conn.execute(query).mappings()
        ]

    return {"overdue": rows(overdue), "upcoming": rows(upcoming)}


def recent(conn: Connection) -> list[dict[str, Any]]:
    """The 10 latest entries up to now. One dated in the future waits until its time comes."""
    query = newest_first(activity_select().where(activities.c.occurred_at <= clock.now())).limit(RECENT)
    return [
        {
            "id": r["id"],
            "type": r["type"],
            "kind": r["kind"],
            "description": r["description"],
            "occurred_at": r["occurred_at"],
            "record": record_of(r),
            "added_by": r["added_by"],
        }
        for r in conn.execute(query).mappings()
    ]


def dashboard(conn: Connection) -> dict[str, Any]:
    by_month = months(conn)
    return {
        "open": open_pipeline(conn),
        "won_this_month": {"count": by_month[-1]["deals"], "revenue": by_month[-1]["revenue"]},
        "won_last_month": {"count": by_month[-2]["deals"], "revenue": by_month[-2]["revenue"]},
        "won_12_months": {"count": sum(m["deals"] for m in by_month), "revenue": sum(m["revenue"] for m in by_month)},
        "months": by_month,
        "funnel": funnel(conn),
        "follow_ups": follow_ups(conn),
        "recent": recent(conn),
    }
