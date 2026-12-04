"""The app as it starts and serves: the mode, the host check, the 503 and the built frontend."""

from pathlib import Path

import pytest
from accountable import config
from accountable.app import create_app
from accountable.db import make_engine
from accountable.migrations import newest
from conftest import bearer
from fastapi.testclient import TestClient

SETTINGS = {
    "DATABASE_URL": "postgresql://user:password@pooler.example:5432/postgres",
    "SUPABASE_URL": "https://project.supabase.example",
    "SUPABASE_PUBLISHABLE_KEY": "sb_publishable_example",
}
RENDER = "accountable.onrender.com"


@pytest.fixture
def built_app(monkeypatch: pytest.MonkeyPatch) -> None:
    """The built app's environment. The tests still hand it a SQLite file, never Postgres."""
    monkeypatch.delenv("ACCOUNTABLE_MODE")
    for name, value in SETTINGS.items():
        monkeypatch.setenv(name, value)


@pytest.fixture
def dist(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> Path:
    folder = tmp_path / "dist"
    (folder / "assets").mkdir(parents=True)
    (folder / "index.html").write_text("<!doctype html><title>Accountable</title>", encoding="utf-8")
    (folder / "assets" / "index-a1b2c3.js").write_text("console.log('app')", encoding="utf-8")
    (folder / "favicon.svg").write_text("<svg></svg>", encoding="utf-8")
    monkeypatch.setattr(config, "DIST", folder)
    return folder


# ------------------------------------------------------------------ the mode


def test_local_mode_starts_with_no_settings(engine, db_file):
    app = create_app(db_file)
    with TestClient(app, base_url="http://127.0.0.1"):
        assert app.state.local is True
        assert app.state.settings is None


def test_local_mode_uses_the_local_file_when_given_no_path(db_file):
    with TestClient(create_app(), base_url="http://127.0.0.1", headers=bearer()) as client:
        assert client.get("/api/organizations").json()["total"] == 30
    assert db_file.exists()


def test_the_built_app_reads_its_settings_as_it_starts(built_app, engine, db_file):
    app = create_app(db_file)
    with TestClient(app, base_url="http://127.0.0.1"):
        assert app.state.local is False
        assert app.state.settings.supabase_url == SETTINGS["SUPABASE_URL"]


def test_the_built_app_wont_start_without_a_setting(built_app, monkeypatch, engine, db_file):
    monkeypatch.delenv("SUPABASE_PUBLISHABLE_KEY")
    with (
        pytest.raises(config.MissingSetting, match="SUPABASE_PUBLISHABLE_KEY"),
        TestClient(create_app(db_file), base_url="http://127.0.0.1"),
    ):
        pass


def test_importing_the_app_needs_no_settings(built_app, monkeypatch):
    for name in SETTINGS:
        monkeypatch.delenv(name)
    # Only the lifespan reads them. test_openapi.py builds the API's description the same way.
    assert create_app().title == "Accountable"


def test_a_start_brings_the_tables_up_to_date(db_file):
    with TestClient(create_app(db_file), base_url="http://127.0.0.1") as client:
        assert client.get("/api/health").status_code == 200
    engine = make_engine(db_file)
    with engine.connect() as c:
        assert c.exec_driver_sql("SELECT version_num FROM alembic_version").scalar() == newest()
    engine.dispose()


# ------------------------------------------------------------------ the host check


def test_local_mode_refuses_renders_address(monkeypatch):
    monkeypatch.setenv("RENDER_EXTERNAL_HOSTNAME", RENDER)
    client = TestClient(create_app(), base_url="http://127.0.0.1")
    assert client.get("/api/health", headers={"host": RENDER}).status_code == 400
    assert client.get("/api/health", headers={"host": "localhost:8000"}).status_code == 200


def test_the_built_app_answers_at_renders_address(built_app, monkeypatch):
    monkeypatch.setenv("RENDER_EXTERNAL_HOSTNAME", RENDER)
    client = TestClient(create_app(), base_url="http://127.0.0.1")
    assert client.get("/api/health", headers={"host": RENDER}).status_code == 200
    assert client.get("/api/health", headers={"host": "127.0.0.1:8080"}).status_code == 200
    assert client.get("/api/health", headers={"host": "evil.example"}).status_code == 400


def test_the_built_app_answers_only_this_computer_off_render(built_app):
    client = TestClient(create_app(), base_url="http://127.0.0.1")
    assert client.get("/api/health", headers={"host": RENDER}).status_code == 400


# ------------------------------------------------------------------ the database out of reach


def test_an_unreachable_database_is_a_503(client, tmp_path):
    client.app.state.engine = make_engine(tmp_path / "no-such-folder" / "accountable.db")
    reply = client.get("/api/organizations")
    assert reply.status_code == 503
    assert reply.json() == {"detail": "Accountable can't reach its database. Try again in a minute."}


# ------------------------------------------------------------------ the built frontend


@pytest.fixture
def served(built_app, dist, engine, db_file):
    with TestClient(create_app(db_file), base_url="http://127.0.0.1") as client:
        yield client


def test_the_built_apps_files_are_cached_for_good(served):
    reply = served.get("/assets/index-a1b2c3.js")
    assert reply.status_code == 200
    assert reply.text == "console.log('app')"
    assert reply.headers["cache-control"] == "public, max-age=31536000, immutable"


@pytest.mark.parametrize("address", ["/", "/deals/12", "/pipeline", "/organizations?q=north"])
def test_every_other_address_gets_index_html_with_no_cache(served, address):
    reply = served.get(address)
    assert reply.status_code == 200
    assert "<title>Accountable</title>" in reply.text
    assert reply.headers["cache-control"] == "no-cache"


def test_a_file_at_the_top_of_the_build_is_served(served):
    assert served.get("/favicon.svg").text == "<svg></svg>"


def test_no_address_reaches_a_file_outside_the_build(served, tmp_path):
    (tmp_path / "secret.txt").write_text("not for the web", encoding="utf-8")
    for address in ("/../secret.txt", "/%2e%2e/secret.txt", "/assets/../../secret.txt"):
        assert "not for the web" not in served.get(address).text


@pytest.mark.parametrize("address", ["/api", "/api/nothing-here", "/api/deals/12/nothing"])
def test_an_unknown_api_address_is_a_404_in_json(served, address):
    reply = served.get(address)
    assert reply.status_code == 404
    assert reply.json() == {"detail": "Not Found"}


@pytest.mark.parametrize("address", ["/docs", "/redoc", "/openapi.json"])
def test_the_built_app_shows_the_sign_in_screen_where_fastapi_would_describe_the_api(served, address):
    reply = served.get(address)
    assert reply.status_code == 200
    assert "<title>Accountable</title>" in reply.text


def test_local_mode_keeps_fastapis_description_of_the_api(client):
    assert client.get("/openapi.json").json()["info"]["title"] == "Accountable"


def test_local_mode_serves_no_frontend(dist, client):
    assert client.get("/").status_code == 404
    assert client.get("/assets/index-a1b2c3.js").status_code == 404
