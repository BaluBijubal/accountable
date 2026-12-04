"""People, and who added and last changed each record (PE2).

Revision ID: 0002
"""

import sqlalchemy as sa
from alembic import op

revision = "0002"
down_revision = "0001"

TABLES = ("organizations", "contacts", "deals", "activities")


def upgrade() -> None:
    op.create_table(
        "people",
        sa.Column("id", sa.Text, primary_key=True),
        sa.Column("display_name", sa.String(200)),
        sa.Column("email", sa.String(200), nullable=False),
        sa.Column("updated_at", sa.DateTime, nullable=False),
    )
    for table in TABLES:
        with op.batch_alter_table(table) as batch:
            for column in ("created_by", "updated_by"):
                batch.add_column(sa.Column(column, sa.Text))
                batch.create_foreign_key(f"fk_{table}_{column}", "people", [column], ["id"])
