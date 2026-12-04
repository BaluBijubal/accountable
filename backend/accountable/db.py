"""The tables, their indexes and constraints, and the engine, on SQLite or Postgres.

This is the only file with settings that apply to just one of the two databases: every query
elsewhere is a SQLAlchemy Core expression that runs on both. Alembic's migrations, in
`migrations/`, make and change the tables; they must give exactly the tables below.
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
    Select,
    String,
    Table,
    Text,
    create_engine,
    event,
    false,
    func,
    select,
)

from .stages import ACTIVITY_KINDS, ACTIVITY_TYPES, PROGRESS, STAGES, STATUSES

NAME_MAX = 200
TEXT_MAX = 10_000
VALUE_MAX = 1_000_000_000

# Any number will do, as long as nothing else on the database takes the same advisory lock.
WRITE_LOCK_KEY = 4_172_026

metadata = MetaData()


def _one_of(column: str, values: tuple[str, ...]) -> str:
    quoted = ", ".join(f"'{v}'" for v in values)
    return f"{column} IN ({quoted})"


def _who(table: str) -> list[Column]:
    """Who added a record and who last changed it (PE2). Empty for the sample data."""
    return [
        Column(column, Text, ForeignKey("people.id", name=f"fk_{table}_{column}"))
        for column in ("created_by", "updated_by")
    ]


people = Table(
    "people",
    metadata,
    Column("id", Text, primary_key=True),
    Column("display_name", String(NAME_MAX)),
    Column("email", String(NAME_MAX), nullable=False),
    Column("updated_at", DateTime, nullable=False),
)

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
    *_who("organizations"),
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
    *_who("contacts"),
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
    *_who("deals"),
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
    *_who("activities"),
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

# The tables whose ids come from a sequence on Postgres.
NUMBERED = (organizations, contacts, deals, activities)


def _python_lower(text: str | None) -> str | None:
    return None if text is None else text.lower()


def _sqlite_engine(path: Path | str) -> Engine:
    """Foreign keys, WAL, a 5-second busy timeout, BEGIN IMMEDIATE for writes, and Python's lower()."""
    engine = create_engine(f"sqlite:///{path}")

    @event.listens_for(engine, "connect")
    def _on_connect(dbapi_connection, _record) -> None:
        # Let SQLAlchemy's "begin" event below start transactions, so writes can take the
        # write lock up front (BEGIN IMMEDIATE) and wait for it rather than fail part-way.
        dbapi_connection.isolation_level = None
        # SQLite's own lower() only knows A to Z; Postgres's knows every letter (concern 15).
        dbapi_connection.create_function("lower", 1, _python_lower, deterministic=True)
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


def postgres_url(url: str) -> str:
    """Supabase's connection string, with psycopg 3 as SQLAlchemy's driver."""
    for prefix in ("postgres://", "postgresql://"):
        if url.startswith(prefix):
            return "postgresql+psycopg://" + url.removeprefix(prefix)
    return url


def make_engine(target: Path | str) -> Engine:
    """An engine on a SQLite file at a path, or on Postgres at a URL.

    Postgres checks each pooled connection before use: Supabase's pooler drops idle ones while
    Render sleeps (concern 21).
    """
    if isinstance(target, str) and "://" in target:
        return create_engine(postgres_url(target), pool_pre_ping=True)
    return _sqlite_engine(target)


def is_postgres(conn: Connection) -> bool:
    return conn.dialect.name == "postgresql"


def write_lock() -> Select:
    """On Postgres, writes run one at a time, as they do on SQLite."""
    return select(func.pg_advisory_xact_lock(WRITE_LOCK_KEY))


@contextmanager
def transaction(engine: Engine, write: bool = True) -> Generator[Connection]:
    """One transaction: committed if the block finishes, rolled back if it raises."""
    with engine.connect() as connection:
        connection = connection.execution_options(accountable_write=write)
        with connection.begin():
            if write and is_postgres(connection):
                connection.execute(write_lock())
            yield connection


def sequence_reset(table: Table) -> Select:
    """Move a table's id sequence past its largest id, or back to the start when it's empty."""
    largest = func.max(table.c.id)
    sequence = func.pg_get_serial_sequence(table.name, "id")
    return select(func.setval(sequence, func.coalesce(largest, 1), largest.is_not(None))).select_from(table)


def reset_id_sequences(conn: Connection) -> None:
    """After rows are written with their own ids, the next id Postgres hands out must be free.

    SQLite needs nothing: it always picks one more than the largest id.
    """
    if is_postgres(conn):
        for table in NUMBERED:
            conn.execute(sequence_reset(table))
