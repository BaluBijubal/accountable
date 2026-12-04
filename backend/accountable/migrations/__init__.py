"""Alembic's migrations, which bring the tables up to date on every start (RN10, concern 14).

`upgrade(engine, fill)` runs them on SQLite or Postgres. Alembic runs on the connection it's
given, with no alembic.ini: `env.py` reads the connection from the config's attributes.
"""

import io
from collections.abc import Callable, Generator
from contextlib import contextmanager
from pathlib import Path

from alembic import command
from alembic.config import Config
from alembic.runtime.migration import MigrationContext
from alembic.script import ScriptDirectory
from sqlalchemy import Connection, Engine, inspect

from ..db import is_postgres, transaction, write_lock

HERE = Path(__file__).parent

# The tables as the MVP made them, before there were migrations.
BEFORE_MIGRATIONS = "0001"


class MigrationError(Exception):
    """The migrations left a row pointing at one that isn't there. Nothing was changed."""


def alembic_config(connection: Connection | None = None, url: str | None = None, output=None) -> Config:
    config = Config(output_buffer=output)
    config.set_main_option("script_location", str(HERE))
    if url:
        config.set_main_option("sqlalchemy.url", url)
    config.attributes["connection"] = connection
    return config


def newest() -> str | None:
    return ScriptDirectory.from_config(alembic_config()).get_current_head()


def _set_foreign_keys(connection: Connection, on: bool) -> None:
    """Straight to the driver, outside any transaction, where SQLite takes notice of it."""
    driver = connection.connection.driver_connection
    assert driver is not None, "a connection in use always has its driver's"
    driver.execute(f"PRAGMA foreign_keys = {'ON' if on else 'OFF'}")


@contextmanager
def _migrating(engine: Engine) -> Generator[Connection]:
    """One connection, in one write transaction, for every migration.

    On SQLite, batch mode copies a table, drops the old one and renames the copy, and with
    foreign keys on, dropping `deals` would delete every activity logged on a deal. SQLite
    ignores the switch inside a transaction, so it goes off before the transaction starts, and
    a foreign key check must pass before the transaction commits.
    """
    with engine.connect() as connection:
        sqlite = connection.dialect.name == "sqlite"
        if sqlite:
            _set_foreign_keys(connection, on=False)
        try:
            with connection.execution_options(accountable_write=True).begin():
                if is_postgres(connection):
                    connection.execute(write_lock())
                yield connection
                if sqlite and connection.exec_driver_sql("PRAGMA foreign_key_check").first() is not None:
                    raise MigrationError("A migration left a row pointing at one that isn't there")
        finally:
            if sqlite:
                _set_foreign_keys(connection, on=True)


def _state(connection: Connection) -> tuple[set[str], str | None]:
    """The tables the database has, leaving out Alembic's own, and the migration it's at."""
    tables = set(inspect(connection).get_table_names()) - {"alembic_version"}
    return tables, MigrationContext.configure(connection).get_current_revision()


def upgrade(engine: Engine, fill: Callable[[Connection], object] | None = None) -> bool:
    """Bring the tables up to date. True if the database had no tables, and then `fill`, if given,
    puts the first rows in them, such as the sample data.

    A database made before migrations has the MVP's tables but no `alembic_version`, so it's
    stamped as the first migration, which made exactly those tables, then brought up to date.

    Two starts can overlap, as when Render starts a new instance while the old one still runs.
    So whether the database is new is decided again under the write lock, and `fill` commits
    with the migrations: a start that waited for the lock finds the tables made and filled, and
    a start cut short leaves no tables, to be filled next time. A database whose tables someone
    has emptied isn't new, and stays empty.
    """
    with transaction(engine, write=False) as connection:
        _, current = _state(connection)
    if current is not None and current == newest():
        return False
    with _migrating(engine) as connection:
        tables, current = _state(connection)
        if current is not None and current == newest():
            return False
        config = alembic_config(connection)
        if current is None and tables:
            command.stamp(config, BEFORE_MIGRATIONS)
        command.upgrade(config, "head")
        if not tables and fill is not None:
            fill(connection)
    return not tables


def postgres_sql() -> str:
    """Every migration as Postgres SQL, without a database (concern 28)."""
    output = io.StringIO()
    command.upgrade(alembic_config(url="postgresql+psycopg://", output=output), "head", sql=True)
    return output.getvalue()
