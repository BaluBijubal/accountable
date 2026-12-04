"""The people behind the records: written on GET /api/me and on a change, names kept up to date
(PE1), and /api/config for the built app's sign-in."""

from datetime import timedelta

from accountable.app import create_app
from accountable.db import people, transaction
from conftest import NOW, ROBIN, SAM, bearer
from fastapi.testclient import TestClient
from sqlalchemy import insert, select

ROBIN_ID = f"local:{ROBIN}"
# How far the frozen clock's zone is ahead of UTC, worked out here rather than by `clock`.
TEAM_OFFSET = int((NOW.astimezone().utcoffset() or timedelta(0)).total_seconds() // 60)


def person(engine, person_id: str) -> dict | None:
    with transaction(engine, write=False) as c:
        row = c.execute(select(people).where(people.c.id == person_id)).mappings().first()
        return dict(row) if row else None


def stored(engine, person_id: str) -> dict:
    """The person's row, which must be there."""
    row = person(engine, person_id)
    assert row is not None, f"{person_id} isn't in people"
    return row


def test_me_adds_the_person(client, engine):
    assert person(engine, ROBIN_ID) is None
    assert client.get("/api/me").json() == {"name": "Robin Voss", "email": ROBIN}
    assert person(engine, ROBIN_ID) == {
        "id": ROBIN_ID,
        "display_name": "Robin Voss",
        "email": ROBIN,
        "updated_at": NOW,
    }


def test_a_person_without_a_display_name_is_their_email(client, engine):
    assert client.get("/api/me", headers=bearer(SAM)).json() == {"name": SAM, "email": SAM}
    assert stored(engine, f"local:{SAM}")["display_name"] is None


def test_a_changed_name_is_brought_up_to_date_on_me(client, engine):
    with transaction(engine) as c:
        c.execute(insert(people).values(id=ROBIN_ID, display_name="Robin V.", email="old@example.com", updated_at=NOW))
    client.get("/api/me")
    assert stored(engine, ROBIN_ID)["display_name"] == "Robin Voss"
    assert stored(engine, ROBIN_ID)["email"] == ROBIN


def test_a_changed_name_is_brought_up_to_date_on_a_change(client, engine):
    with transaction(engine) as c:
        c.execute(insert(people).values(id=ROBIN_ID, display_name="Robin V.", email=ROBIN, updated_at=NOW))
    org = client.post("/api/organizations", json={"name": "Brightwater Clinics"}).json()
    assert stored(engine, ROBIN_ID)["display_name"] == "Robin Voss"
    assert client.get(f"/api/organizations/{org['id']}").json()["added_by"] == "Robin Voss"


def test_an_unchanged_person_isnt_written_again(client, engine, fixed_clock):
    client.get("/api/me")
    first = person(engine, ROBIN_ID)
    client.get("/api/me")
    assert person(engine, ROBIN_ID) == first


def test_config_is_null_in_local_mode(client):
    assert client.get("/api/config", headers={}).json() == {
        "supabase_url": None,
        "supabase_publishable_key": None,
        "utc_offset": TEAM_OFFSET,
    }


def test_config_gives_the_teams_clock(client):
    # The backend's own time zone is the team's (concern 23): here, this computer's at the frozen now.
    assert client.get("/api/config", headers={}).json()["utc_offset"] == TEAM_OFFSET


def test_config_gives_the_built_apps_settings(monkeypatch, engine, db_file):
    monkeypatch.delenv("ACCOUNTABLE_MODE")
    monkeypatch.setenv("DATABASE_URL", "postgresql://user:password@pooler.example:5432/postgres")
    monkeypatch.setenv("SUPABASE_URL", "https://project.supabase.example")
    monkeypatch.setenv("SUPABASE_PUBLISHABLE_KEY", "sb_publishable_example")
    with TestClient(create_app(db_file), base_url="http://127.0.0.1") as client:
        assert client.get("/api/config").json() == {
            "supabase_url": "https://project.supabase.example",
            "supabase_publishable_key": "sb_publishable_example",
            "utc_offset": TEAM_OFFSET,
        }
