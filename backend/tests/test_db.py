"""The database itself enforces its rules: CHECKs, foreign keys, unlinking and cascades."""

import pytest
from accountable.db import (
    activities,
    contacts,
    deals,
    make_engine,
    organizations,
    reset_id_sequences,
    sequence_reset,
    transaction,
    write_lock,
)
from conftest import NOW
from sqlalchemy import delete, insert, select, text
from sqlalchemy.dialects import postgresql
from sqlalchemy.exc import IntegrityError


def test_foreign_keys_and_wal_are_on(engine):
    with transaction(engine, write=False) as c:
        assert c.execute(text("PRAGMA foreign_keys")).scalar() == 1
        assert c.execute(text("PRAGMA journal_mode")).scalar() == "wal"
        assert c.execute(text("PRAGMA busy_timeout")).scalar() == 5000


def test_lower_knows_accented_letters(engine, make_org):
    """SQLite's own lower() only knows A to Z, so search would miss "Émile" (concern 15)."""
    make_org("Émile Bakery")
    make_org("Boulangerie ÉMILE")
    make_org("Emile Plumbing")
    with transaction(engine, write=False) as c:
        found = c.execute(select(organizations.c.name).where(organizations.c.name.ilike("%émile%"))).scalars()
        assert sorted(found) == ["Boulangerie ÉMILE", "Émile Bakery"]
        assert c.execute(select(text("lower(NULL)"))).scalar() is None


def test_writes_on_postgres_take_one_lock_first():
    sql = str(write_lock().compile(dialect=postgresql.dialect()))
    assert "pg_advisory_xact_lock" in sql


def test_id_sequences_move_past_the_largest_id_on_postgres():
    sql = str(sequence_reset(deals).compile(dialect=postgresql.dialect()))
    assert "setval" in sql and "pg_get_serial_sequence" in sql and "max(deals.id)" in sql


def test_resetting_id_sequences_does_nothing_on_sqlite(engine, make_org):
    make_org()
    with transaction(engine) as c:
        reset_id_sequences(c)
        new = c.execute(
            insert(organizations).values(name="Next", created_at=NOW, updated_at=NOW).returning(organizations.c.id)
        )
        assert new.scalar_one() == 2


@pytest.mark.parametrize(
    "url", ["postgres://u:p@db.example:5432/postgres", "postgresql://u:p@db.example:5432/postgres"]
)
def test_a_postgres_url_gets_psycopg_and_a_ping(url):
    engine = make_engine(url)
    assert engine.url.drivername == "postgresql+psycopg"
    assert engine.pool._pre_ping
    engine.dispose()


def deal_row(**values):
    row = {
        "name": "Deal",
        "stage": "new",
        "value": 1000,
        "probability": 10,
        "position": 1.0,
        "furthest_stage": "new",
        "created_at": NOW,
        "updated_at": NOW,
    }
    row.update(values)
    return row


def activity_row(**values):
    row = {
        "type": "note",
        "kind": "logged",
        "description": "Note",
        "occurred_at": NOW,
        "done": False,
        "created_at": NOW,
        "updated_at": NOW,
    }
    row.update(values)
    return row


@pytest.mark.parametrize(
    "values",
    [
        {"stage": "closed"},
        {"value": -1},
        {"probability": 101},
        {"probability": -1},
        {"furthest_stage": "lost"},
    ],
    ids=["bad stage", "negative value", "probability 101", "probability -1", "furthest stage lost"],
)
def test_checks_refuse_a_bad_deal(engine, values):
    with pytest.raises(IntegrityError), transaction(engine) as c:
        c.execute(insert(deals).values(**deal_row(**values)))


def test_checks_refuse_a_bad_status_type_and_kind(engine, make_contact):
    with pytest.raises(IntegrityError), transaction(engine) as c:
        c.execute(insert(contacts).values(name="X", status="vip", created_at=NOW, updated_at=NOW))
    contact_id = make_contact()
    for bad in ({"type": "meeting"}, {"kind": "system"}):
        with pytest.raises(IntegrityError), transaction(engine) as c:
            c.execute(insert(activities).values(**activity_row(contact_id=contact_id, **bad)))


def test_an_activity_needs_exactly_one_of_contact_and_deal(engine, make_contact, make_deal):
    contact_id, deal_id = make_contact(), make_deal()
    with pytest.raises(IntegrityError), transaction(engine) as c:
        c.execute(insert(activities).values(**activity_row(contact_id=contact_id, deal_id=deal_id)))
    with pytest.raises(IntegrityError), transaction(engine) as c:
        c.execute(insert(activities).values(**activity_row()))
    with transaction(engine) as c:
        c.execute(insert(activities).values(**activity_row(contact_id=contact_id)))
        c.execute(insert(activities).values(**activity_row(deal_id=deal_id)))


def test_a_link_to_a_missing_record_is_refused(engine):
    with pytest.raises(IntegrityError), transaction(engine) as c:
        c.execute(insert(contacts).values(name="X", organization_id=999, created_at=NOW, updated_at=NOW))


def test_the_database_does_the_unlinking_and_deleting(engine, make_org, make_contact, make_deal, log_activity, read):
    org = make_org()
    maya = make_contact(organization_id=org)
    deal = make_deal(organization_id=org, contact_id=maya)
    on_maya = log_activity(contact_id=maya)
    on_deal = log_activity(deal_id=deal)

    with transaction(engine) as c:
        c.execute(delete(organizations).where(organizations.c.id == org))
    assert read.contact(maya)["organization_id"] is None
    assert read.deal(deal)["organization_id"] is None

    with transaction(engine) as c:
        c.execute(delete(contacts).where(contacts.c.id == maya))
    assert read.deal(deal)["contact_id"] is None
    assert [a["id"] for a in read.activities()] == [on_deal] and on_maya != on_deal

    with transaction(engine) as c:
        c.execute(delete(deals).where(deals.c.id == deal))
    assert read.activities() == []
