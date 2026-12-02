"""Search, sort and paging, shared by the three tables (TB2 to TB4).

- Search matches any part of the listed fields, ignoring case. `ilike()` becomes ILIKE on
  Postgres; `%` and `_` are escaped so they match literally.
- Blanks sort last in both directions. Names sort without regard to case. Stage sorts in
  pipeline order, and status sorts Lead, Qualified, Customer. `id` breaks ties.
- A page past the end returns the last page and its number.
"""

from collections.abc import Sequence
from datetime import date
from typing import Any

from sqlalchemy import ColumnElement, Connection, RowMapping, Select, case, func, or_, select

from . import clock
from .db import contacts, deals, organizations
from .rules import expected_revenue, is_late
from .stages import OPEN_STAGES, STAGES, STATUSES

PAGE_SIZE = 25


def escape_like(text: str) -> str:
    return text.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")


def search(q: str | None, fields: Sequence[ColumnElement[Any]]) -> ColumnElement[bool] | None:
    q = (q or "").strip()
    if not q:
        return None
    pattern = f"%{escape_like(q)}%"
    return or_(*(field.ilike(pattern, escape="\\") for field in fields))


def in_order(column: ColumnElement[Any], values: Sequence[str]) -> ColumnElement[int]:
    """Sort a text column in a fixed order, such as the stages in pipeline order."""
    return case({value: index for index, value in enumerate(values)}, value=column)


def order_by(expression: ColumnElement[Any], direction: str, tiebreak: ColumnElement[Any]) -> list[Any]:
    """Blanks last in both directions, then the id, so the pages are stable."""
    ordered = expression.desc() if direction == "desc" else expression.asc()
    return [ordered.nulls_last(), tiebreak.asc()]


def nocase(column: ColumnElement[Any]) -> ColumnElement[Any]:
    return func.lower(column)


def page_window(total: int, page: int) -> tuple[int, int]:
    """The page to show, clamped to the last one, and its offset."""
    last = max(1, -(-total // PAGE_SIZE))
    page = min(max(1, page), last)
    return page, (page - 1) * PAGE_SIZE


def paged(conn: Connection, query: Select, count_query: Select, page: int) -> tuple[Sequence[RowMapping], int, int]:
    total = conn.execute(count_query).scalar_one()
    page, offset = page_window(total, page)
    rows = conn.execute(query.limit(PAGE_SIZE).offset(offset)).mappings().all()
    return rows, total, page


def ref(row: Any, prefix: str) -> dict[str, Any] | None:
    id_ = row[f"{prefix}_id"]
    return None if id_ is None else {"id": id_, "name": row[f"{prefix}_name"]}


# ------------------------------------------------------------------ organizations


def organization_figures() -> tuple[ColumnElement[int], ColumnElement[int], ColumnElement[int]]:
    """Each organization's number of contacts, number of open deals and open value."""
    contact_count = select(func.count()).where(contacts.c.organization_id == organizations.c.id).scalar_subquery()
    open_deal = (deals.c.organization_id == organizations.c.id) & deals.c.stage.in_(OPEN_STAGES)
    open_count = select(func.count()).where(open_deal).scalar_subquery()
    open_value = select(func.coalesce(func.sum(deals.c.value), 0)).where(open_deal).scalar_subquery()
    return contact_count, open_count, open_value


def organization_page(conn: Connection, q: str | None, sort: str, direction: str, page: int) -> dict[str, Any]:
    contact_count, open_count, open_value = organization_figures()
    columns = {
        "name": nocase(organizations.c.name),
        "industry": nocase(organizations.c.industry),
        "website": nocase(organizations.c.website),
        "contacts": contact_count,
        "open_deals": open_count,
        "open_value": open_value,
    }
    sort_by = columns.get(sort, columns["name"])
    where = search(q, [organizations.c.name, organizations.c.industry, organizations.c.website])
    query = select(
        organizations.c.id,
        organizations.c.name,
        organizations.c.industry,
        organizations.c.website,
        contact_count.label("contact_count"),
        open_count.label("open_count"),
        open_value.label("open_value"),
    ).order_by(*order_by(sort_by, direction, organizations.c.id))
    count = select(func.count()).select_from(organizations)
    if where is not None:
        query, count = query.where(where), count.where(where)
    rows, total, page = paged(conn, query, count, page)
    return {"items": [dict(r) for r in rows], "total": total, "page": page, "page_size": PAGE_SIZE}


# ------------------------------------------------------------------ contacts


def contact_select() -> Select:
    org = organizations.alias("org")
    return select(
        contacts,
        org.c.id.label("org_id"),
        org.c.name.label("org_name"),
    ).select_from(contacts.outerjoin(org, contacts.c.organization_id == org.c.id))


def to_contact(row: Any) -> dict[str, Any]:
    out = {
        key: row[key]
        for key in (
            "id",
            "name",
            "email",
            "phone",
            "job_title",
            "organization_id",
            "status",
            "created_at",
            "updated_at",
        )
    }
    out["organization"] = ref(row, "org")
    return out


def contact_page(
    conn: Connection, q: str | None, status: str | None, sort: str, direction: str, page: int
) -> dict[str, Any]:
    org = organizations.alias("org")
    base = contacts.outerjoin(org, contacts.c.organization_id == org.c.id)
    columns = {
        "name": nocase(contacts.c.name),
        "organization": nocase(org.c.name),
        "job_title": nocase(contacts.c.job_title),
        "email": nocase(contacts.c.email),
        "phone": contacts.c.phone,
        "status": in_order(contacts.c.status, STATUSES),
    }
    sort_by = columns.get(sort, columns["name"])
    where = search(q, [contacts.c.name, contacts.c.email, contacts.c.phone, contacts.c.job_title, org.c.name])

    # The counts follow the search but ignore the chosen status.
    counts_query = select(contacts.c.status, func.count()).select_from(base).group_by(contacts.c.status)
    if where is not None:
        counts_query = counts_query.where(where)
    by_status = {s: 0 for s in STATUSES}
    by_status.update({s: n for s, n in conn.execute(counts_query).all()})
    status_counts = {"all": sum(by_status.values()), **by_status}

    query = (
        select(contacts, org.c.id.label("org_id"), org.c.name.label("org_name"))
        .select_from(base)
        .order_by(*order_by(sort_by, direction, contacts.c.id))
    )
    count = select(func.count()).select_from(base)
    filters = [f for f in (where, contacts.c.status == status if status in STATUSES else None) if f is not None]
    if filters:
        query, count = query.where(*filters), count.where(*filters)
    rows, total, page = paged(conn, query, count, page)
    return {
        "items": [to_contact(r) for r in rows],
        "total": total,
        "page": page,
        "page_size": PAGE_SIZE,
        "status_counts": status_counts,
    }


# ------------------------------------------------------------------ deals


def deal_joins():
    org = organizations.alias("org")
    person = contacts.alias("person")
    joined = deals.outerjoin(org, deals.c.organization_id == org.c.id).outerjoin(
        person, deals.c.contact_id == person.c.id
    )
    return org, person, joined


def deal_select() -> Select:
    org, person, joined = deal_joins()
    return select(
        deals,
        org.c.id.label("org_id"),
        org.c.name.label("org_name"),
        person.c.id.label("person_id"),
        person.c.name.label("person_name"),
    ).select_from(joined)


def to_deal(row: Any, today: date | None = None) -> dict[str, Any]:
    today = today or clock.today()
    out = {
        key: row[key]
        for key in (
            "id",
            "name",
            "organization_id",
            "contact_id",
            "stage",
            "value",
            "probability",
            "close_date",
            "position",
            "created_at",
            "updated_at",
        )
    }
    out["organization"] = ref(row, "org")
    out["contact"] = ref(row, "person")
    out["expected"] = expected_revenue(row["value"], row["probability"])
    out["is_late"] = is_late(row["stage"], row["close_date"], today)
    return out


def deal_page(conn: Connection, q: str | None, sort: str, direction: str, page: int) -> dict[str, Any]:
    org, person, joined = deal_joins()
    columns = {
        "name": nocase(deals.c.name),
        "organization": nocase(org.c.name),
        "contact": nocase(person.c.name),
        "stage": in_order(deals.c.stage, STAGES),
        "value": deals.c.value,
        "probability": deals.c.probability,
        "close_date": deals.c.close_date,
    }
    sort_by = columns.get(sort, columns["close_date"])
    where = search(q, [deals.c.name, org.c.name, person.c.name])
    query = (
        select(
            deals,
            org.c.id.label("org_id"),
            org.c.name.label("org_name"),
            person.c.id.label("person_id"),
            person.c.name.label("person_name"),
        )
        .select_from(joined)
        .order_by(*order_by(sort_by, direction, deals.c.id))
    )
    count = select(func.count()).select_from(joined)
    if where is not None:
        query, count = query.where(where), count.where(where)
    rows, total, page = paged(conn, query, count, page)
    today = clock.today()
    return {"items": [to_deal(r, today) for r in rows], "total": total, "page": page, "page_size": PAGE_SIZE}


def deal_summary(row: Any, today: date) -> dict[str, Any]:
    return {
        "id": row["id"],
        "name": row["name"],
        "stage": row["stage"],
        "value": row["value"],
        "probability": row["probability"],
        "close_date": row["close_date"],
        "is_late": is_late(row["stage"], row["close_date"], today),
    }


def options(conn: Connection, table: Any, q: str | None, *extra: ColumnElement[bool]) -> list[dict[str, Any]]:
    """Up to 20 {id, name} for a picker, names starting with the search first."""
    query = select(table.c.id, table.c.name)
    where = search(q, [table.c.name])
    if where is not None:
        query = query.where(where)
    for condition in extra:
        query = query.where(condition)
    q_clean = escape_like((q or "").strip())
    starts = table.c.name.ilike(f"{q_clean}%", escape="\\") if q_clean else None
    ordering = [case((starts, 0), else_=1)] if starts is not None else []
    query = query.order_by(*ordering, nocase(table.c.name), table.c.id).limit(20)
    return [dict(r) for r in conn.execute(query).mappings()]
