"""The committed frontend/openapi.json matches the API, so the frontend's generated types can't fall behind it."""

from typing import Any

import coverage
import pytest
from accountable.openapi import OUTPUT, describe
from fastapi import FastAPI


@pytest.fixture
def fastapi_untraced(monkeypatch: pytest.MonkeyPatch) -> None:
    """Pauses coverage while FastAPI builds the description, since only FastAPI's own code runs then.

    Coverage's tracer makes FastAPI's code about five times slower: the build took 0.6s under
    coverage, against 0.1s without, near enough the one-second limit that a busy computer pushed this
    test over it three times. Coverage doesn't measure FastAPI, so the pause loses nothing it reports.
    """
    build = FastAPI.openapi

    def paused(app: FastAPI) -> dict[str, Any]:
        running = coverage.Coverage.current()
        if running is None:
            return build(app)
        running.stop()
        try:
            return build(app)
        finally:
            running.start()

    monkeypatch.setattr(FastAPI, "openapi", paused)


@pytest.mark.usefixtures("fastapi_untraced")
def test_the_committed_description_matches_the_api(monkeypatch: pytest.MonkeyPatch):
    # As `npm run types` writes it: not in local mode, and with none of the built app's settings.
    monkeypatch.delenv("ACCOUNTABLE_MODE")
    assert OUTPUT.exists(), "Run npm run types to write frontend/openapi.json"
    committed = OUTPUT.read_text(encoding="utf-8")
    assert committed == describe(), "The API has changed. Run npm run types, then commit frontend/openapi.json."
