"""The board: six columns of cards in position order, with their figures (PL1, PL5).

The open columns hold every open deal. Won and Lost hold only the deals closed in the last
30 days (today and the 29 days before), and have no expected revenue.
"""

from datetime import timedelta
from typing import Any

from sqlalchemy import Connection, and_, or_, select

from . import clock
from .db import deals, organizations
from .rules import expected_revenue, is_late
from .stages import CLOSED_STAGES, OPEN_STAGES, STAGES


def pipeline(conn: Connection) -> dict[str, Any]:
    today = clock.today()
    since = today - timedelta(days=29)
    org = organizations.alias("org")
    query = (
        select(
            deals.c.id,
            deals.c.name,
            deals.c.stage,
            deals.c.value,
            deals.c.probability,
            deals.c.close_date,
            org.c.id.label("org_id"),
            org.c.name.label("org_name"),
        )
        .select_from(deals.outerjoin(org, deals.c.organization_id == org.c.id))
        .where(
            or_(
                deals.c.stage.in_(OPEN_STAGES),
                and_(deals.c.stage.in_(CLOSED_STAGES), deals.c.close_date >= since, deals.c.close_date <= today),
            )
        )
        .order_by(deals.c.position, deals.c.id)
    )
    columns: dict[str, dict[str, Any]] = {
        stage: {"stage": stage, "count": 0, "value": 0, "expected": 0 if stage in OPEN_STAGES else None, "cards": []}
        for stage in STAGES
    }
    board = {"count": 0, "value": 0, "expected": 0}
    for row in conn.execute(query).mappings():
        column = columns[row["stage"]]
        column["cards"].append(
            {
                "id": row["id"],
                "name": row["name"],
                "organization": None if row["org_id"] is None else {"id": row["org_id"], "name": row["org_name"]},
                "value": row["value"],
                "probability": row["probability"],
                "close_date": row["close_date"],
                "is_late": is_late(row["stage"], row["close_date"], today),
            }
        )
        column["count"] += 1
        column["value"] += row["value"]
        if row["stage"] in OPEN_STAGES:
            expected = expected_revenue(row["value"], row["probability"])
            column["expected"] += expected
            board["count"] += 1
            board["value"] += row["value"]
            board["expected"] += expected
    return {"board": board, "columns": list(columns.values())}
