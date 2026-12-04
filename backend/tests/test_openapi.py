"""The committed frontend/openapi.json matches the API, so the frontend's generated types can't fall behind it."""

import pytest
from accountable.openapi import OUTPUT, describe


def test_the_committed_description_matches_the_api(monkeypatch: pytest.MonkeyPatch):
    # As `npm run types` writes it: not in local mode, and with none of the built app's settings.
    monkeypatch.delenv("ACCOUNTABLE_MODE")
    assert OUTPUT.exists(), "Run npm run types to write frontend/openapi.json"
    committed = OUTPUT.read_text(encoding="utf-8")
    assert committed == describe(), "The API has changed. Run npm run types, then commit frontend/openapi.json."
