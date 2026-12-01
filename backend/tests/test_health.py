from fastapi.testclient import TestClient

from accountable.app import create_app


def test_health_answers():
    client = TestClient(create_app())
    reply = client.get("/api/health")
    assert reply.status_code == 200
    assert reply.json() == {"status": "ok", "app": "accountable"}
