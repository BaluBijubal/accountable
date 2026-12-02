"""The four tables, their indexes and constraints, and the engine.

This is the only file with settings that apply only to SQLite: every query elsewhere is a
SQLAlchemy Core expression that also runs on Postgres.
"""

from collections.abc import Generator
from contextlib import contextmanager
from pathlib import Path

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    Column,
    Connection,
    Date,
    DateTime,
    Engine,
    Float,
    ForeignKey,
    Index,
    Integer,
    MetaData,
    String,
    Table,
    Text,
    create_engine,
    event,
    false,
    inspect,
)

from .stages import ACTIVITY_KINDS, ACTIVITY_TYPES, PROGRESS, STAGES, STATUSES

NAME_MAX = 200
TEXT_MAX = 10_000
VALUE_MAX = 1_000_000_000

metadata = MetaData()


def _one_of(column: str, values: tuple[str, ...]) -> str:
    quoted = ", ".join(f"'{v}'" for v in values)
    return f"{column} IN ({quoted})"


organizations = Table(
    "organizations",
    metadata,
    Column("id", Integer, primary_key=True),
    Column("name", String(NAME_MAX), nullable=False),
    Column("website", String(NAME_MAX)),
    Column("industry", String(NAME_MAX)),
    Column("notes", Text),
    Column("created_at", DateTime, nullable=False),
    Column("updated_at", DateTime, nullable=False),
)

contacts = Table(
    "contacts",
    metadata,
    Column("id", Integer, primary_key=True),
    Column("name", String(NAME_MAX), nullable=False),
    Column("email", String(NAME_MAX)),
    Column("phone", String(NAME_MAX)),
    Column("job_title", String(NAME_MAX)),
    Column("organization_id", Integer, ForeignKey("organizations.id", ondelete="SET NULL"), index=True),
    Column("status", String(20), nullable=False, server_default="lead"),
    Column("created_at", DateTime, nullable=False),
    Column("updated_at", DateTime, nullable=False),
    CheckConstraint(_one_of("status", STATUSES), name="contacts_status"),
)

deals = Table(
    "deals",
    metadata,
    Column("id", Integer, primary_key=True),
    Column("name", String(NAME_MAX), nullable=False),
    Column("organization_id", Integer, ForeignKey("organizations.id", ondelete="SET NULL"), index=True),
    Column("contact_id", Integer, ForeignKey("contacts.id", ondelete="SET NULL"), index=True),
    Column("stage", String(20), nullable=False),
    Column("value", Integer, nullable=False),
    Column("probability", Integer, nullable=False),
    Column("close_date", Date, index=True),
    Column("position", Float, nullable=False),
    Column("furthest_stage", String(20), nullable=False),
    Column("created_at", DateTime, nullable=False),
    Column("updated_at", DateTime, nullable=False),
    CheckConstraint(_one_of("stage", STAGES), name="deals_stage"),
    CheckConstraint(_one_of("furthest_stage", PROGRESS), name="deals_furthest_stage"),
    CheckConstraint(f"value >= 0 AND value <= {VALUE_MAX}", name="deals_value"),
    CheckConstraint("probability >= 0 AND probability <= 100", name="deals_probability"),
    Index("ix_deals_stage_position", "stage", "position"),
)

activities = Table(
    "activities",
    metadata,
    Column("id", Integer, primary_key=True),
    Column("type", String(20), nullable=False),
    Column("kind", String(20), nullable=False, server_default="logged"),
    Column("description", Text, nullable=False),
    Column("occurred_at", DateTime, nullable=False, index=True),
    Column("follow_up_date", Date),
    Column("done", Boolean, nullable=False, server_default=false()),
    Column("contact_id", Integer, ForeignKey("contacts.id", ondelete="CASCADE"), index=True),
    Column("deal_id", Integer, ForeignKey("deals.id", ondelete="CASCADE"), index=True),
    Column("created_at", DateTime, nullable=False),
    Column("updated_at", DateTime, nullable=False),
    CheckConstraint(_one_of("type", ACTIVITY_TYPES), name="activities_type"),
    CheckConstraint(_one_of("kind", ACTIVITY_KINDS), name="activities_kind"),
    CheckConstraint(
        "(contact_id IS NOT NULL AND deal_id IS NULL) OR (contact_id IS NULL AND deal_id IS NOT NULL)",
        name="activities_one_link",
    ),
)

# Follow-ups that aren't done, for the dashboard's overdue and upcoming lists.
Index(
    "ix_activities_follow_up_open",
    activities.c.follow_up_date,
    sqlite_where=activities.c.done == false(),
    postgresql_where=activities.c.done == false(),
)


def make_engine(path: Path | str) -> Engine:
    """An engine on the SQLite file at `path`, with foreign keys, WAL and a 5-second busy timeout."""
    engine = create_engine(f"sqlite:///{path}")

    @event.listens_for(engine, "connect")
    def _on_connect(dbapi_connection, _record) -> None:
        # Let SQLAlchemy's "begin" event below start transactions, so writes can take the
        # write lock up front (BEGIN IMMEDIATE) and wait for it rather than fail part-way.
        dbapi_connection.isolation_level = None
        cursor = dbapi_connection.cursor()
        cursor.execute("PRAGMA foreign_keys = ON")
        cursor.execute("PRAGMA journal_mode = WAL")
        cursor.execute("PRAGMA busy_timeout = 5000")
        cursor.execute("PRAGMA synchronous = NORMAL")
        cursor.close()

    @event.listens_for(engine, "begin")
    def _on_begin(connection: Connection) -> None:
        write = connection.get_execution_options().get("accountable_write", False)
        connection.exec_driver_sql("BEGIN IMMEDIATE" if write else "BEGIN")

    return engine


@contextmanager
def transaction(engine: Engine, write: bool = True) -> Generator[Connection]:
    """One transaction: committed if the block finishes, rolled back if it raises."""
    with engine.connect() as connection:
        connection = connection.execution_options(accountable_write=write)
        with connection.begin():
            yield connection


def create_tables(engine: Engine) -> bool:
    """Create any missing tables. True if the database was new (it had no tables)."""
    was_new = not inspect(engine).has_table("organizations")
    metadata.create_all(engine)
    return was_new
