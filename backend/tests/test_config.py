"""The mode, and the built app's settings (RN8)."""

import os

import pytest
from accountable import config

SETTINGS = {
    "DATABASE_URL": "postgresql://user:password@pooler.example:5432/postgres",
    "SUPABASE_URL": "https://project.supabase.example",
    "SUPABASE_PUBLISHABLE_KEY": "sb_publishable_example",
}


@pytest.fixture
def built_app(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.delenv("ACCOUNTABLE_MODE")
    for name, value in SETTINGS.items():
        monkeypatch.setenv(name, value)


def test_the_tests_run_in_local_mode_without_the_settings():
    """conftest.py removes them, so a shell that exported them changes nothing."""
    assert config.is_local()
    assert not any(name in os.environ for name in SETTINGS)


def test_the_built_app_reads_its_three_settings(built_app):
    assert not config.is_local()
    settings = config.settings()
    assert settings.database_url == SETTINGS["DATABASE_URL"]
    assert settings.supabase_url == SETTINGS["SUPABASE_URL"]
    assert settings.supabase_publishable_key == SETTINGS["SUPABASE_PUBLISHABLE_KEY"]


@pytest.mark.parametrize("missing", list(SETTINGS))
def test_the_built_app_wont_start_without_each_setting(built_app, monkeypatch, missing):
    monkeypatch.delenv(missing)
    with pytest.raises(config.MissingSetting, match=missing):
        config.settings()


def test_a_blank_setting_counts_as_missing(built_app, monkeypatch):
    monkeypatch.setenv("SUPABASE_URL", "  ")
    with pytest.raises(config.MissingSetting, match="SUPABASE_URL"):
        config.settings()


def test_supabase_url_loses_a_trailing_slash(built_app, monkeypatch):
    monkeypatch.setenv("SUPABASE_URL", "https://project.supabase.example/")
    assert config.settings().supabase_url == "https://project.supabase.example"


def test_local_mode_answers_this_computer_only(monkeypatch):
    monkeypatch.setenv("RENDER_EXTERNAL_HOSTNAME", "accountable.onrender.com")
    assert config.allowed_hosts() == ["127.0.0.1", "localhost"]


def test_the_built_app_adds_renders_address(built_app, monkeypatch):
    assert config.allowed_hosts() == ["127.0.0.1", "localhost"]
    monkeypatch.setenv("RENDER_EXTERNAL_HOSTNAME", "accountable.onrender.com")
    assert config.allowed_hosts() == ["127.0.0.1", "localhost", "accountable.onrender.com"]


def test_the_local_database_is_accountable_db_or_the_tests_own(tmp_path, monkeypatch):
    monkeypatch.setenv("ACCOUNTABLE_DB", str(tmp_path / "nested" / "test.db"))
    assert config.local_db_path() == tmp_path / "nested" / "test.db"
    assert (tmp_path / "nested").is_dir()
    monkeypatch.delenv("ACCOUNTABLE_DB")
    assert config.local_db_path() == config.REPO_ROOT / "data" / "accountable.db"
