"""Every change is kept for good (RN3), and a new database starts with the sample data (RN2, DB8)."""

from fastapi.testclient import TestClient
from sqlalchemy import func, select

from accountable.app import create_app
from accountable.db import create_tables, make_engine, organizations, transaction


def count_orgs(path) -> int:
    engine = make_engine(path)
    try:
        with transaction(engine, write=False) as c:
            return c.execute(select(func.count()).select_from(organizations)).scalar_one()
    finally:
        engine.dispose()


def test_every_change_is_still_there_after_a_restart(db_file):
    engine = make_engine(db_file)
    create_tables(engine)
    engine.dispose()
    with TestClient(create_app(db_file), base_url="http://127.0.0.1") as client:
        org = client.post("/api/organizations", json={"name": "Brightwater Clinics"}).json()
        deal = client.post("/api/deals", json={"name": "Annual", "organization_id": org["id"], "value": 18_500}).json()
        client.post(f"/api/deals/{deal['id']}/move", json={"stage": "won"})
        client.patch(f"/api/organizations/{org['id']}", json={"industry": "Healthcare"})
    # The first app has stopped and its engine is closed. A new one on the same file sees everything.
    with TestClient(create_app(db_file), base_url="http://127.0.0.1") as client:
        saved = client.get(f"/api/organizations/{org['id']}").json()
        assert saved["industry"] == "Healthcare"
        assert saved["won_value"] == 18_500
        assert client.get(f"/api/deals/{deal['id']}").json()["stage"] == "won"
        assert [e["description"] for e in client.get(f"/api/deals/{deal['id']}/timeline").json()["items"]] == [
            "Moved from New to Won"
        ]


def test_a_change_is_saved_before_the_reply(db_file):
    """Another connection sees the change as soon as the reply arrives (RN3)."""
    engine = make_engine(db_file)
    create_tables(engine)
    with TestClient(create_app(db_file), base_url="http://127.0.0.1") as client:
        client.post("/api/organizations", json={"name": "Seen at once"})
        with transaction(engine, write=False) as c:
            names = [r.name for r in c.execute(select(organizations.c.name))]
        assert names == ["Seen at once"]
    engine.dispose()


def test_a_new_file_gets_the_sample_data(db_file):
    assert not db_file.exists()
    with TestClient(create_app(db_file), base_url="http://127.0.0.1") as client:
        assert client.get("/api/health").status_code == 200
    assert count_orgs(db_file) == 30


def test_an_existing_empty_database_isnt_seeded_again(db_file):
    engine = make_engine(db_file)
    create_tables(engine)
    engine.dispose()
    with TestClient(create_app(db_file), base_url="http://127.0.0.1"):
        pass
    assert count_orgs(db_file) == 0
    with TestClient(create_app(db_file), base_url="http://127.0.0.1"):
        pass
    assert count_orgs(db_file) == 0
