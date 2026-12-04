"""The backend's rules (spec, Backend rules). They run inside the request's transaction.

Every function that adds a row, or sets `updated_at`, takes `by`: the id of the signed-in person
whose change it is. Everything a change does counts as theirs, automatic entries included (PE2).
Renumbering a column sets no `updated_at`, so it records no one.
"""

from dataclasses import asdict, dataclass
from datetime import date
from typing import Any

from sqlalchemy import Connection, func, insert, select, update

from . import clock
from .db import activities, contacts, deals
from .stages import CLOSED_STAGES, PROBABILITY, PROGRESS, STAGE_NAMES, further, is_open

# Two positions closer than this trigger a renumbering of the column.
MIN_GAP = 0.000001


class NotFound(Exception):
    """A record that doesn't exist. Becomes a 404: {"detail": "Deal not found"}."""

    def __init__(self, what: str):
        super().__init__(f"{what} not found")
        self.detail = f"{what} not found"


class RuleError(Exception):
    """A broken rule. Becomes a 422 in the same shape as a failed check."""

    def __init__(self, field: str, message: str):
        super().__init__(message)
        self.field = field
        self.message = message


# ---------------------------------------------------------------- figures


def expected_revenue(value: int, probability: int) -> int:
    """Value times probability, rounded to the nearest dollar with halves rounding up."""
    return (value * probability + 50) // 100


def is_late(stage: str, close_date: date | None, today: date) -> bool:
    """An open deal whose close date is before today. A deal due today isn't late."""
    return is_open(stage) and close_date is not None and close_date < today


# ---------------------------------------------------------------- stage changes


@dataclass
class Changes:
    """What a stage change did, so the message after a drop can say exactly that (PL4)."""

    stage_changed: bool = False
    from_stage: str | None = None
    to_stage: str | None = None
    probability: int | None = None
    close_date_set: date | None = None
    became_customer: dict[str, Any] | None = None

    def as_dict(self) -> dict[str, Any]:
        return asdict(self)


def _log(conn: Connection, *, description: str, kind: str, by: str, deal_id=None, contact_id=None) -> None:
    now = clock.now()
    conn.execute(
        insert(activities).values(
            type="note",
            kind=kind,
            description=description,
            occurred_at=now,
            follow_up_date=None,
            done=False,
            deal_id=deal_id,
            contact_id=contact_id,
            created_at=now,
            updated_at=now,
            created_by=by,
            updated_by=by,
        )
    )


def check_close_date(stage: str, close_date: date | None) -> None:
    """A won or lost deal's close date can't be after today."""
    if stage in CLOSED_STAGES and close_date is not None and close_date > clock.today():
        raise RuleError("close_date", "A won or lost deal can't close after today")


def make_customer(conn: Connection, contact_id: int | None, deal_name: str, *, by: str) -> dict[str, Any] | None:
    """A win makes the main contact a customer, with an entry saying so (ST3).

    Returns {id, name} of the contact who became a customer, or None if nobody changed.
    """
    if contact_id is None:
        return None
    contact = conn.execute(
        select(contacts.c.id, contacts.c.name, contacts.c.status).where(contacts.c.id == contact_id)
    ).first()
    if contact is None or contact.status == "customer":
        return None
    conn.execute(
        update(contacts)
        .where(contacts.c.id == contact_id)
        .values(status="customer", updated_at=clock.now(), updated_by=by)
    )
    _log(
        conn,
        description=f"Became a customer when {deal_name} was won",
        kind="became_customer",
        by=by,
        contact_id=contact_id,
    )
    return {"id": contact.id, "name": contact.name}


def change_stage(
    conn: Connection,
    deal: dict[str, Any],
    new_stage: str,
    probability: int | None = None,
    close_date: date | None = None,
    *,
    by: str,
) -> tuple[dict[str, Any], Changes]:
    """Apply ST1 to ST4 and ST7 to a deal moving to `new_stage`.

    `deal` holds the deal as it will be saved, apart from the stage change: its id, name,
    stage, contact_id and furthest_stage. `probability` and `close_date` are the ones the
    same request gives, if any. Returns the values to save and what changed. The caller
    saves the values and sets the position.
    """
    old_stage = deal["stage"]
    changes = Changes()
    if new_stage == old_stage:
        return {}, changes

    values: dict[str, Any] = {
        "stage": new_stage,
        "probability": probability if probability is not None else PROBABILITY[new_stage],
        "furthest_stage": further(deal["furthest_stage"], new_stage),
        "updated_at": clock.now(),
        "updated_by": by,
    }
    changes.stage_changed = True
    changes.from_stage = old_stage
    changes.to_stage = new_stage
    changes.probability = values["probability"]

    if new_stage in CLOSED_STAGES:
        closes = close_date if close_date is not None else clock.today()
        check_close_date(new_stage, closes)
        values["close_date"] = closes
        changes.close_date_set = closes

    _log(
        conn,
        description=f"Moved from {STAGE_NAMES[old_stage]} to {STAGE_NAMES[new_stage]}",
        kind="stage_change",
        by=by,
        deal_id=deal["id"],
    )
    if new_stage == "won":
        changes.became_customer = make_customer(conn, deal.get("contact_id"), deal["name"], by=by)
    return values, changes


def new_deal_values(values: dict[str, Any]) -> dict[str, Any]:
    """Fill in a new deal's probability, furthest stage and close date (ST5).

    The furthest stage starts at the deal's stage, or at New for a deal added straight into Lost.
    """
    stage = values.get("stage") or "new"
    filled: dict[str, Any] = dict(values, stage=stage)
    if filled.get("probability") is None:
        filled["probability"] = PROBABILITY[stage]
    filled["furthest_stage"] = stage if stage in PROGRESS else "new"
    if stage in CLOSED_STAGES and filled.get("close_date") is None:
        filled["close_date"] = clock.today()
    check_close_date(stage, filled.get("close_date"))
    return filled


def new_deal_effects(conn: Connection, deal: dict[str, Any], *, by: str) -> Changes:
    """After a new deal is saved: one added straight into Won makes its main contact a customer.

    It gets no stage-change entry, because nothing moved (ST5).
    """
    changes = Changes()
    if deal["stage"] == "won":
        changes.became_customer = make_customer(conn, deal.get("contact_id"), deal["name"], by=by)
    if deal["stage"] in CLOSED_STAGES:
        changes.close_date_set = deal.get("close_date")
    return changes


# ---------------------------------------------------------------- positions


def _positions(conn: Connection, stage: str, exclude_id: int | None = None):
    query = select(deals.c.id, deals.c.position).where(deals.c.stage == stage)
    if exclude_id is not None:
        query = query.where(deals.c.id != exclude_id)
    return query


def position_top(conn: Connection, stage: str, exclude_id: int | None = None) -> float:
    """1 less than the first card's position, or 0 in an empty column."""
    query = select(func.min(deals.c.position)).where(deals.c.stage == stage)
    if exclude_id is not None:
        query = query.where(deals.c.id != exclude_id)
    first = conn.execute(query).scalar()
    return 0.0 if first is None else first - 1


def renumber(conn: Connection, stage: str) -> None:
    """Number a column's deals 1, 2, 3 in their current order."""
    rows = conn.execute(select(deals.c.id).where(deals.c.stage == stage).order_by(deals.c.position, deals.c.id)).all()
    for number, row in enumerate(rows, start=1):
        conn.execute(update(deals).where(deals.c.id == row.id).values(position=float(number)))


def position_after(conn: Connection, stage: str, after_id: int | None, moving_id: int | None = None) -> float:
    """The position for a card dropped just below `after_id`, or at the top when it's None.

    The neighbours are found among every deal at that stage, including old won and lost
    deals that aren't on the board, so the order stays right.
    """
    if after_id is None:
        return position_top(conn, stage, exclude_id=moving_id)
    if after_id == moving_id:
        raise RuleError("after_id", "A card can't be dropped below itself")

    for attempt in range(2):
        above = conn.execute(select(deals.c.stage, deals.c.position).where(deals.c.id == after_id)).first()
        if above is None or above.stage != stage:
            raise RuleError("after_id", "Drop the card below a deal in the same column")
        below_query = select(func.min(deals.c.position)).where(
            deals.c.stage == stage, deals.c.position > above.position
        )
        if moving_id is not None:
            below_query = below_query.where(deals.c.id != moving_id)
        below = conn.execute(below_query).scalar()
        if below is None:
            return above.position + 1
        middle = (above.position + below) / 2
        if middle - above.position >= MIN_GAP or attempt == 1:
            return middle
        renumber(conn, stage)
    raise AssertionError("unreachable")


# ---------------------------------------------------------------- deals


def get_deal_row(conn: Connection, deal_id: int):
    deal = conn.execute(select(deals).where(deals.c.id == deal_id)).mappings().first()
    if deal is None:
        raise NotFound("Deal")
    return deal


def check_main_contact(conn: Connection, contact_id: int | None, organization_id: int | None) -> None:
    """A deal's main contact must be at the deal's organization."""
    if contact_id is None:
        return
    contact = conn.execute(select(contacts.c.organization_id).where(contacts.c.id == contact_id)).first()
    if contact is None:
        raise RuleError("contact_id", "That contact no longer exists")
    if organization_id is None or contact.organization_id != organization_id:
        raise RuleError("contact_id", "Choose a contact at this organization")


def create_deal(conn: Connection, values: dict[str, Any], *, by: str) -> tuple[int, Changes]:
    """Add a deal at the top of its column, applying ST5."""
    check_main_contact(conn, values.get("contact_id"), values.get("organization_id"))
    filled = new_deal_values(values)
    now = clock.now()
    filled["position"] = position_top(conn, filled["stage"])
    filled["created_at"] = now
    filled["updated_at"] = now
    filled["created_by"] = by
    filled["updated_by"] = by
    deal_id = conn.execute(insert(deals).values(**filled).returning(deals.c.id)).scalar_one()
    changes = new_deal_effects(conn, dict(filled, id=deal_id), by=by)
    return deal_id, changes


def update_deal(conn: Connection, deal_id: int, changes_in: dict[str, Any], *, by: str) -> Changes:
    """Edit a deal. A stage change applies the stage rules and puts it at the top of its new column.

    `changes_in` holds only the fields the request sets.
    """
    current = get_deal_row(conn, deal_id)
    values = dict(changes_in)

    org_changed = "organization_id" in values and values["organization_id"] != current["organization_id"]
    organization_id = values.get("organization_id", current["organization_id"])
    contact_changed = "contact_id" in values and values["contact_id"] != current["contact_id"]
    if contact_changed:
        # A newly chosen main contact must be at the deal's organization.
        check_main_contact(conn, values["contact_id"], organization_id)
    elif org_changed and current["contact_id"] is not None:
        # Changing the organization clears the main contact if they aren't at the new one, whether
        # or not the request sends the same contact back. One who has moved there stays.
        at = conn.execute(select(contacts.c.organization_id).where(contacts.c.id == current["contact_id"])).scalar()
        if organization_id is None or at != organization_id:
            values["contact_id"] = None

    new_stage = values.pop("stage", current["stage"])
    stage_changes = Changes()
    if new_stage != current["stage"]:
        merged = dict(current, **values)
        stage_values, stage_changes = change_stage(
            conn,
            merged,
            new_stage,
            probability=values.get("probability"),
            close_date=values.get("close_date"),
            by=by,
        )
        values.update(stage_values)
        values["position"] = position_top(conn, new_stage, exclude_id=deal_id)
    else:
        if "close_date" in values:
            check_close_date(current["stage"], values["close_date"])

    if values:
        values["updated_at"] = clock.now()
        values["updated_by"] = by
        conn.execute(update(deals).where(deals.c.id == deal_id).values(**values))
    return stage_changes


def move_deal(conn: Connection, deal_id: int, stage: str, after_id: int | None, *, by: str) -> Changes:
    """A drop on the board: a new place, and maybe a new stage.

    A move within the same column only changes the position: no entry, and no change of probability.
    """
    current = get_deal_row(conn, deal_id)
    position = position_after(conn, stage, after_id, moving_id=deal_id)
    values: dict[str, Any] = {"position": position, "updated_at": clock.now(), "updated_by": by}
    changes = Changes()
    if stage != current["stage"]:
        stage_values, changes = change_stage(conn, dict(current), stage, by=by)
        values.update(stage_values)
    conn.execute(update(deals).where(deals.c.id == deal_id).values(**values))
    return changes


# ---------------------------------------------------------------- activities


def check_activity(values: dict[str, Any]) -> None:
    """Exactly one of contact and deal, and Done only with a follow-up date."""
    has_contact = values.get("contact_id") is not None
    has_deal = values.get("deal_id") is not None
    if has_contact == has_deal:
        raise RuleError("record", "Log the activity on one contact or one deal")
    if values.get("done") and values.get("follow_up_date") is None:
        raise RuleError("done", "Add a follow-up date before ticking Done")
