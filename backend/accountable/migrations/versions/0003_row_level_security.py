"""Every table closed to Supabase's Data API, on Postgres (concern 29).

Supabase answers anyone holding the project's publishable key, which every browser has, at its own
REST address, for any table in the public schema that row level security doesn't guard. Accountable
never uses that: only the backend reaches the tables. With row level security on and no policies,
the Data API reads and writes nothing, while the backend, which owns the tables, isn't restricted.
A migration that adds a table switches it on there too; `test_migrations.py` checks every table.

SQLAlchemy has no construct for it, so it's the one statement written out. SQLite has no such
thing and nothing to guard.

Revision ID: 0003
"""

from alembic import op

revision = "0003"
down_revision = "0002"

TABLES = ("organizations", "contacts", "deals", "activities", "people", "alembic_version")


def upgrade() -> None:
    if op.get_context().dialect.name != "postgresql":
        return
    for table in TABLES:
        op.execute(f"ALTER TABLE {table} ENABLE ROW LEVEL SECURITY")
