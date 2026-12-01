import pytest
from fastapi.testclient import TestClient

from accountable.app import create_app


def test_health_answers():
    client = TestClient(create_app(), base_url="http://127.0.0.1")
    reply = client.get("/api/health")
    assert reply.status_code == 200
    assert reply.json() == {"status": "ok", "app": "accountable"}


@pytest.mark.parametrize("host", ["127.0.0.1:8000", "localhost:5173", "localhost"])
def test_requests_addressed_to_this_computer_are_answered(host):
    client = TestClient(create_app(), base_url="http://127.0.0.1")
    assert client.get("/api/health", headers={"host": host}).status_code == 200


@pytest.mark.parametrize("host", ["evil.example", "evil.example:8000", "192.168.1.20:8000"])
def test_requests_addressed_to_another_name_are_refused(host):
    """A page can't reach the API by pointing a domain of its own at 127.0.0.1 (DNS rebinding)."""
    client = TestClient(create_app(), base_url="http://127.0.0.1")
    assert client.get("/api/health", headers={"host": host}).status_code == 400
    assert client.get("/api/contacts", headers={"host": host}).status_code == 400
