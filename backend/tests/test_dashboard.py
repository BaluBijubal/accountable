"""Every dashboard figure, on hand-worked data with today as Tuesday, Dec 1, 2026 (DB1 to DB8)."""

from datetime import date, datetime, timedelta

import pytest
from accountable.db import deals, transaction
from conftest import NOW
from sqlalchemy import update


@pytest.fixture
def data(engine, make_org, make_contact, make_deal, log_activity):
    org = make_org("Brightwater Clinics")
    maya = make_contact("Maya Chen", organization_id=org)

    def deal(name, stage, value, created=datetime(2026, 6, 1, 9, 0), furthest=None, **values):
        deal_id = make_deal(name, organization_id=org, stage=stage, value=value, **values)
        with transaction(engine) as c:
            c.execute(
                update(deals).where(deals.c.id == deal_id).values(created_at=created, furthest_stage=furthest or stage)
            )
        return deal_id

    ids = {
        "d1": deal("D1", "new", 10_000),
        "d2": deal("D2", "qualified", 20_000),
        "d3": deal("D3", "proposal", 12_345, probability=25),
        "d4": deal("D4", "negotiation", 40_000),
        "w1": deal("W1", "won", 18_500, close_date=date(2026, 12, 1)),
        "w2": deal("W2", "won", 25_000, close_date=date(2026, 11, 26)),
        "w3": deal("W3", "won", 10_000, close_date=date(2026, 11, 3)),
        "w4": deal("W4", "won", 5_000, close_date=date(2026, 1, 15), created=datetime(2026, 1, 1, 0, 0)),
        "w5": deal("W5", "won", 99_000, close_date=date(2025, 12, 31), created=datetime(2025, 12, 15, 9, 0)),
        "l1": deal("L1", "lost", 64_000, close_date=date(2026, 11, 28), furthest="proposal"),
    }

    follow = {
        "f1": log_activity("Send the revised quote", deal_id=ids["d1"], follow_up_date=date(2026, 11, 24)),
        "f2": log_activity("Call about renewal terms", contact_id=maya, follow_up_date=date(2026, 11, 30)),
        "f3": log_activity("Confirm the seat count", deal_id=ids["d2"], follow_up_date=date(2026, 12, 1)),
        "f4": log_activity("Agree the start date", deal_id=ids["d3"], follow_up_date=date(2026, 12, 8)),
        "f5": log_activity("Eight days away", deal_id=ids["d3"], follow_up_date=date(2026, 12, 9)),
        "f6": log_activity("Done and overdue", deal_id=ids["d3"], follow_up_date=date(2026, 11, 20), done=True),
        "f7": log_activity("Done and upcoming", deal_id=ids["d3"], follow_up_date=date(2026, 12, 3), done=True),
    }
    return ids, follow, maya


def dashboard(client):
    reply = client.get("/api/dashboard")
    assert reply.status_code == 200
    return reply.json()


def test_headline_figures(client, data):
    d = dashboard(client)
    assert d["open"] == {
        "count": 4,
        "value": 82_345,
        "expected": 1_000 + 5_000 + 3_086 + 30_000,
        "by_stage": [
            {"stage": "new", "count": 1, "value": 10_000},
            {"stage": "qualified", "count": 1, "value": 20_000},
            {"stage": "proposal", "count": 1, "value": 12_345},
            {"stage": "negotiation", "count": 1, "value": 40_000},
        ],
    }
    assert d["won_this_month"] == {"count": 1, "revenue": 18_500}
    assert d["won_last_month"] == {"count": 2, "revenue": 35_000}
    assert d["won_12_months"] == {"count": 4, "revenue": 58_500}


def test_months(client, data):
    months = dashboard(client)["months"]
    assert [m["month"] for m in months] == [f"2026-{n:02d}" for n in range(1, 13)]
    assert months[0] == {"month": "2026-01", "revenue": 5_000, "deals": 1}
    assert all(m["revenue"] == 0 and m["deals"] == 0 for m in months[1:10])
    assert months[10] == {"month": "2026-11", "revenue": 35_000, "deals": 2}
    assert months[11] == {"month": "2026-12", "revenue": 18_500, "deals": 1}


def test_the_funnel_counts_deals_created_in_the_last_12_months(client, data):
    assert dashboard(client)["funnel"] == [
        {"stage": "new", "count": 9, "value": 204_845, "share": None},
        {"stage": "qualified", "count": 8, "value": 194_845, "share": 95},
        {"stage": "proposal", "count": 7, "value": 174_845, "share": 90},
        {"stage": "negotiation", "count": 5, "value": 98_500, "share": 56},
        {"stage": "won", "count": 4, "value": 58_500, "share": 59},
    ]


def test_follow_ups(client, data):
    ids, follow, maya = data
    fu = dashboard(client)["follow_ups"]
    assert [f["id"] for f in fu["overdue"]] == [follow["f1"], follow["f2"]]
    assert [f["id"] for f in fu["upcoming"]] == [follow["f3"], follow["f4"]]
    assert fu["overdue"][0] == {
        "id": follow["f1"],
        "description": "Send the revised quote",
        "follow_up_date": "2026-11-24",
        "record": {"kind": "deal", "id": ids["d1"], "name": "D1"},
    }
    assert fu["overdue"][1]["record"] == {"kind": "contact", "id": maya, "name": "Maya Chen"}


def test_recent_activity_is_the_10_latest_up_to_now(client, make_contact, log_activity):
    maya = make_contact()
    entries = [log_activity(f"entry {i}", contact_id=maya, occurred_at=NOW - timedelta(hours=i)) for i in range(12)]
    log_activity("in the future", contact_id=maya, occurred_at=NOW + timedelta(minutes=1))
    recent = dashboard(client)["recent"]
    assert [r["id"] for r in recent] == entries[:10]
    assert recent[0]["record"] == {"kind": "contact", "id": maya, "name": "Maya Chen"}
    assert set(recent[0]) == {"id", "type", "kind", "description", "occurred_at", "record", "added_by"}


def test_a_win_shows_this_month(client, data):
    ids, _, _ = data
    client.post(f"/api/deals/{ids['d4']}/move", json={"stage": "won", "after_id": None})
    d = dashboard(client)
    assert d["won_this_month"] == {"count": 2, "revenue": 58_500}
    assert d["open"]["count"] == 3
    assert d["recent"][0]["description"] == "Moved from Negotiation to Won"


def test_with_no_data_everything_is_zero(client):
    d = dashboard(client)
    assert d["open"]["count"] == d["open"]["value"] == d["open"]["expected"] == 0
    assert len(d["months"]) == 12 and all(m["revenue"] == 0 and m["deals"] == 0 for m in d["months"])
    assert [f["count"] for f in d["funnel"]] == [0, 0, 0, 0, 0]
    assert all(f["share"] is None for f in d["funnel"])
    assert d["follow_ups"] == {"overdue": [], "upcoming": []}
    assert d["recent"] == []
    assert d["won_this_month"] == d["won_last_month"] == d["won_12_months"] == {"count": 0, "revenue": 0}
