"""Shared setup: local mode with none of the built app's settings, a fresh database file per
test, a TestClient signed in as a stand-in person, and a clock fixed at Tuesday, Dec 1, 2026,
10:00 AM, plus small helpers for making records.

Every unit test must run in under a second, since CI's machine is much slower: a test whose
call takes a second or more fails, unless CI is set.
"""

import os
import shutil
from collections.abc import Iterator
from datetime import date, datetime
from pathlib import Path
from typing import Any

import pytest
from accountable import auth, clock, migrations, rules
from accountable.app import create_app
from accountable.db import activities, contacts, deals, make_engine, organizations, transaction
from fastapi.testclient import TestClient
from sqlalchemy import Connection, Engine, insert, select

NOW = datetime(2026, 12, 1, 10, 0)
TODAY = NOW.date()

# The built app's settings. No test reads them from the shell or .env.
SETTINGS = ("DATABASE_URL", "SUPABASE_URL", "SUPABASE_PUBLISHABLE_KEY")

ROBIN = "robin@example.com"
TESS = "tess@example.com"
SAM = "sam@example.com"

SLOW = 1.0


def bearer(email: str = ROBIN) -> dict[str, str]:
    """The header that signs a request in as a stand-in person."""
    return {"Authorization": f"Bearer local:{email}"}


def as_robin(conn: Connection) -> str:
    """Robin's id, for a test that calls a rule directly, once Robin is in `people` (PE2)."""
    robin = auth.stand_in(f"local:{ROBIN}")
    auth.remember(conn, robin)
    return robin.id


@pytest.hookimpl(hookwrapper=True)
def pytest_runtest_makereport(item: pytest.Item, call: pytest.CallInfo):
    outcome = yield
    report = outcome.get_result()
    if call.when == "call" and report.passed and call.duration >= SLOW and not os.environ.get("CI"):
        report.outcome = "failed"
        report.longrepr = (
            f"{item.nodeid} took {call.duration:.2f}s. Every unit test must run in under {SLOW:.0f} second, "
            "since CI's machine is much slower."
        )


@pytest.fixture(autouse=True)
def local_mode(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("ACCOUNTABLE_MODE", "local")
    monkeypatch.setenv("ACCOUNTABLE_DB", str(tmp_path / "accountable.db"))
    monkeypatch.delenv("RENDER_EXTERNAL_HOSTNAME", raising=False)
    for name in SETTINGS:
        monkeypatch.delenv(name, raising=False)


@pytest.fixture(autouse=True)
def fixed_clock() -> Iterator[None]:
    clock.freeze(NOW)
    yield
    clock.freeze(None)


@pytest.fixture(scope="session")
def template_db(tmp_path_factory: pytest.TempPathFactory) -> Path:
    """A database migrated once for the whole run, which each test copies."""
    path = tmp_path_factory.mktemp("template") / "accountable.db"
    engine = make_engine(path)
    migrations.upgrade(engine)
    engine.dispose()
    return path


@pytest.fixture
def db_file(tmp_path: Path) -> Path:
    """The test's own database file, which ACCOUNTABLE_DB names. It doesn't exist yet."""
    return tmp_path / "accountable.db"


@pytest.fixture
def engine(db_file: Path, template_db: Path) -> Iterator[Engine]:
    """An engine on a database with its tables but no rows, so the app won't seed it."""
    shutil.copyfile(template_db, db_file)
    engine = make_engine(db_file)
    yield engine
    engine.dispose()


@pytest.fixture
def client(engine: Engine, db_file: Path) -> Iterator[TestClient]:
    with TestClient(create_app(db_file), base_url="http://127.0.0.1", headers=bearer()) as client:
        yield client


@pytest.fixture
def conn(engine: Engine):
    """One connection in a transaction, for testing the rules directly."""
    with transaction(engine) as connection:
        yield connection


# ------------------------------------------------------------------ helpers


def _insert(engine: Engine, table, values: dict[str, Any]) -> int:
    with transaction(engine) as c:
        return c.execute(insert(table).values(**values).returning(table.c.id)).scalar_one()


@pytest.fixture
def make_org(engine: Engine):
    def make(name: str = "Brightwater Clinics", **values: Any) -> int:
        return _insert(engine, organizations, {"name": name, "created_at": NOW, "updated_at": NOW, **values})

    return make


@pytest.fixture
def make_contact(engine: Engine):
    def make(name: str = "Maya Chen", organization_id: int | None = None, status: str = "lead", **values: Any) -> int:
        return _insert(
            engine,
            contacts,
            {
                "name": name,
                "organization_id": organization_id,
                "status": status,
                "created_at": NOW,
                "updated_at": NOW,
                **values,
            },
        )

    return make


@pytest.fixture
def make_deal(engine: Engine):
    """A deal made the way the API makes one: at the top of its column, with ST5 applied."""

    def make(
        name: str = "Brightwater annual subscription",
        organization_id: int | None = None,
        stage: str = "new",
        value: int = 10_000,
        **values: Any,
    ) -> int:
        with transaction(engine) as c:
            deal_id, _ = rules.create_deal(
                c,
                {"name": name, "organization_id": organization_id, "stage": stage, "value": value, **values},
                by=as_robin(c),
            )
        return deal_id

    return make


@pytest.fixture
def log_activity(engine: Engine):
    def log(
        description: str = "Called about pricing",
        *,
        deal_id: int | None = None,
        contact_id: int | None = None,
        occurred_at: datetime = NOW,
        type: str = "call",
        kind: str = "logged",
        follow_up_date: date | None = None,
        done: bool = False,
    ) -> int:
        return _insert(
            engine,
            activities,
            {
                "type": type,
                "kind": kind,
                "description": description,
                "occurred_at": occurred_at,
                "follow_up_date": follow_up_date,
                "done": done,
                "deal_id": deal_id,
                "contact_id": contact_id,
                "created_at": occurred_at,
                "updated_at": occurred_at,
            },
        )

    return log


@pytest.fixture
def read(engine: Engine):
    """Read rows straight from the database: read.deal(id), read.contact(id), read.activities(deal_id=...)."""

    class Reader:
        def deal(self, deal_id: int) -> dict[str, Any] | None:
            with transaction(engine, write=False) as c:
                row = c.execute(select(deals).where(deals.c.id == deal_id)).mappings().first()
                return dict(row) if row else None

        def contact(self, contact_id: int) -> dict[str, Any] | None:
            with transaction(engine, write=False) as c:
                row = c.execute(select(contacts).where(contacts.c.id == contact_id)).mappings().first()
                return dict(row) if row else None

        def org(self, org_id: int) -> dict[str, Any] | None:
            with transaction(engine, write=False) as c:
                row = c.execute(select(organizations).where(organizations.c.id == org_id)).mappings().first()
                return dict(row) if row else None

        def activities(self, **where: Any) -> list[dict[str, Any]]:
            query = select(activities).order_by(activities.c.occurred_at, activities.c.id)
            for column, value in where.items():
                query = query.where(activities.c[column] == value)
            with transaction(engine, write=False) as c:
                return [dict(r) for r in c.execute(query).mappings()]

        def column(self, stage: str) -> list[int]:
            with transaction(engine, write=False) as c:
                rows = c.execute(
                    select(deals.c.id).where(deals.c.stage == stage).order_by(deals.c.position, deals.c.id)
                )
                return [r.id for r in rows]

    return Reader()
