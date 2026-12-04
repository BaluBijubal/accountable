"""The migrations make and change the tables on every start (RN10, concern 14)."""

import sqlite3

import pytest
from accountable import migrations, seed
from accountable.db import activities, contacts, deals, make_engine, metadata, organizations, transaction
from accountable.migrations import alembic_config
from alembic import command
from alembic.autogenerate import compare_metadata
from alembic.runtime.migration import MigrationContext
from conftest import NOW, TODAY
from sqlalchemy import event, insert, inspect, select, text

TABLES = {"people", "organizations", "contacts", "deals", "activities", "alembic_version"}


def table_names(engine) -> set[str]:
    with transaction(engine, write=False) as c:
        return set(inspect(c).get_table_names())


def version(engine) -> str | None:
    with transaction(engine, write=False) as c:
        return MigrationContext.configure(c).get_current_revision()


@pytest.fixture
def before_migrations(db_file):
    """A database as the MVP made it: its four tables, with the sample data, and no alembic_version."""
    engine = make_engine(db_file)
    with migrations._migrating(engine) as c:
        command.upgrade(alembic_config(c), migrations.BEFORE_MIGRATIONS)
        c.execute(text("DROP TABLE alembic_version"))
    data = seed.generate(TODAY)
    with transaction(engine) as c:
        for table, rows in ((organizations, data.orgs), (contacts, data.contacts), (deals, data.deals)):
            c.execute(insert(table), seed.clean(rows))
        c.execute(insert(activities), seed.clean(data.activities))
    yield engine
    engine.dispose()


def organization_names(engine) -> list[str]:
    with transaction(engine, write=False) as c:
        return [r.name for r in c.execute(select(organizations.c.name))]


def test_a_new_database_gets_every_table(db_file):
    engine = make_engine(db_file)
    assert migrations.upgrade(engine) is True
    assert table_names(engine) == TABLES
    assert version(engine) == migrations.newest()
    engine.dispose()


def test_a_new_database_is_filled_as_it_is_made(db_file):
    engine = make_engine(db_file)
    assert migrations.upgrade(engine, fill=seed.fill) is True
    assert len(organization_names(engine)) == 30
    engine.dispose()


def test_an_empty_database_with_its_tables_isnt_new(engine):
    assert migrations.upgrade(engine, fill=seed.fill) is False
    with transaction(engine, write=False) as c:
        assert seed.counts(c) == {"organizations": 0, "contacts": 0, "deals": 0, "activities": 0}


def test_a_start_that_waited_for_another_leaves_its_data_alone(db_file):
    """Two starts at once, as when Render starts a new instance while the old one runs. Both find
    no tables. The second waits for the write lock while the first makes and fills them, and
    someone adds a record. Once it has the lock, the second must find the database no longer new."""
    first, second = make_engine(db_file), make_engine(db_file)
    finished: list[bool] = []

    def first_start_finishes_while_second_waits(_conn, _cursor, statement: str, *_) -> None:
        if statement == "BEGIN IMMEDIATE" and not finished:
            finished.append(True)
            migrations.upgrade(first, fill=seed.fill)
            with transaction(first) as c:
                c.execute(insert(organizations).values(name="Added straight after", created_at=NOW, updated_at=NOW))

    event.listen(second, "before_cursor_execute", first_start_finishes_while_second_waits)
    assert migrations.upgrade(second, fill=seed.fill) is False
    assert finished
    names = organization_names(second)
    assert len(names) == 31 and "Added straight after" in names
    first.dispose()
    second.dispose()


def test_a_start_cut_short_leaves_no_tables_and_the_next_fills_them(db_file):
    engine = make_engine(db_file)

    def cut_short(_conn) -> None:
        raise KeyboardInterrupt

    with pytest.raises(KeyboardInterrupt):
        migrations.upgrade(engine, fill=cut_short)
    assert table_names(engine) == set()

    assert migrations.upgrade(engine, fill=seed.fill) is True
    assert len(organization_names(engine)) == 30
    engine.dispose()


def test_a_database_made_before_migrations_keeps_every_row(before_migrations):
    with transaction(before_migrations, write=False) as c:
        before = seed.counts(c)
    assert before["activities"] > 0 and any(a["deal_id"] for a in seed.generate(TODAY).activities)

    assert migrations.upgrade(before_migrations) is False

    with transaction(before_migrations, write=False) as c:
        assert seed.counts(c) == before
        assert c.execute(text("SELECT count(*) FROM activities WHERE created_by IS NOT NULL")).scalar() == 0
    assert table_names(before_migrations) == TABLES
    assert version(before_migrations) == migrations.newest()


def test_a_broken_link_stops_the_migration_and_changes_nothing(before_migrations, db_file):
    with transaction(before_migrations) as c:
        deal_id = c.execute(text("SELECT min(id) FROM deals")).scalar()
    before_migrations.dispose()
    raw = sqlite3.connect(db_file)
    raw.execute("PRAGMA foreign_keys = OFF")
    raw.execute("UPDATE deals SET organization_id = 99999 WHERE id = ?", (deal_id,))
    raw.commit()
    raw.close()

    with pytest.raises(migrations.MigrationError):
        migrations.upgrade(before_migrations)
    assert "people" not in table_names(before_migrations)
    assert version(before_migrations) is None
    with transaction(before_migrations, write=False) as c:
        assert c.execute(text("PRAGMA foreign_keys")).scalar() == 1


def test_the_migrations_give_the_tables_db_py_describes(engine):
    with engine.connect() as c:
        assert compare_metadata(MigrationContext.configure(c), metadata) == []
        index = c.execute(text("SELECT sql FROM sqlite_master WHERE name = 'ix_activities_follow_up_open'")).scalar()
        assert index.endswith("WHERE done = 0")


def test_the_migrations_render_as_postgres_sql():
    sql = migrations.postgres_sql()
    assert "CREATE TABLE people (" in sql
    assert "CREATE INDEX ix_activities_follow_up_open ON activities (follow_up_date) WHERE done = false" in sql
    for table in ("organizations", "contacts", "deals", "activities"):
        assert f"ALTER TABLE {table} ADD COLUMN created_by TEXT" in sql
        assert (
            f"ALTER TABLE {table} ADD CONSTRAINT fk_{table}_updated_by FOREIGN KEY(updated_by) REFERENCES people (id)"
            in sql
        )


def test_every_table_is_closed_to_supabases_data_api():
    # Supabase's Data API answers anyone with the publishable key, which every browser has, for any
    # table row level security doesn't guard. With it on and no policies, the Data API gets nothing,
    # while the backend, which owns the tables, isn't restricted. A new table needs it too.
    sql = migrations.postgres_sql()
    for table in [*metadata.tables, "alembic_version"]:
        assert f"ALTER TABLE {table} ENABLE ROW LEVEL SECURITY" in sql, table


def test_a_second_upgrade_does_nothing(engine, monkeypatch):
    def refuse(*_args, **_kwargs):
        raise AssertionError("upgrade ran a migration on an up-to-date database")

    monkeypatch.setattr(migrations.command, "upgrade", refuse)
    monkeypatch.setattr(migrations.command, "stamp", refuse)
    assert migrations.upgrade(engine) is False
