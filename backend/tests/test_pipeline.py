"""The board: its six columns, their cards and figures (PL1, PL2, PL5)."""

from datetime import date


def board(client):
    reply = client.get("/api/pipeline")
    assert reply.status_code == 200
    return reply.json()


def column(data, stage):
    return next(c for c in data["columns"] if c["stage"] == stage)


def test_six_columns_in_order(client):
    assert [c["stage"] for c in board(client)["columns"]] == [
        "new",
        "qualified",
        "proposal",
        "negotiation",
        "won",
        "lost",
    ]


def test_the_open_columns_hold_every_open_deal(client, make_deal):
    for i in range(30):
        make_deal(f"d{i}", stage="proposal", close_date=date(2025, 1, 1))  # even very late ones
    assert column(board(client), "proposal")["count"] == 30


def test_won_and_lost_hold_only_the_last_30_days(client, make_deal):
    in_29 = make_deal("Won 29 days ago", stage="won", close_date=date(2026, 11, 2))
    make_deal("Won 30 days ago", stage="won", close_date=date(2026, 11, 1))
    today = make_deal("Won today", stage="won")
    lost_29 = make_deal("Lost 29 days ago", stage="lost", close_date=date(2026, 11, 2))
    make_deal("Lost 30 days ago", stage="lost", close_date=date(2026, 11, 1))
    data = board(client)
    assert {c["id"] for c in column(data, "won")["cards"]} == {in_29, today}
    assert [c["id"] for c in column(data, "lost")["cards"]] == [lost_29]


def test_the_figures(client, make_deal):
    make_deal("a", stage="new", value=10_000)
    make_deal("b", stage="new", value=2, probability=25)
    make_deal("c", stage="negotiation", value=12_345, probability=25)
    make_deal("w", stage="won", value=50_000)
    make_deal("l", stage="lost", value=7_000)
    data = board(client)
    assert data["board"] == {"count": 3, "value": 22_347, "expected": 1_000 + 1 + 3_086}
    new = column(data, "new")
    assert (new["count"], new["value"], new["expected"]) == (2, 10_002, 1_001)
    assert column(data, "qualified") | {"cards": None} == {
        "stage": "qualified",
        "count": 0,
        "value": 0,
        "expected": 0,
        "cards": None,
    }
    won, lost = column(data, "won"), column(data, "lost")
    assert (won["count"], won["value"], won["expected"]) == (1, 50_000, None)
    assert (lost["count"], lost["value"], lost["expected"]) == (1, 7_000, None)


def test_cards_carry_late_and_come_in_position_order(client, make_org, make_deal):
    org = make_org("Brightwater Clinics")
    late = make_deal(
        "Late", organization_id=org, stage="proposal", close_date=date(2026, 11, 30), value=72_000, probability=60
    )
    on_time = make_deal("Due today", stage="proposal", close_date=date(2026, 12, 1))
    undated = make_deal("Undated", stage="proposal")
    client.post(f"/api/deals/{late}/move", json={"stage": "proposal", "after_id": undated})
    cards = column(board(client), "proposal")["cards"]
    assert [c["id"] for c in cards] == [undated, late, on_time]
    assert cards[1] == {
        "id": late,
        "name": "Late",
        "organization": {"id": org, "name": "Brightwater Clinics"},
        "value": 72_000,
        "probability": 60,
        "close_date": "2026-11-30",
        "is_late": True,
    }
    assert [c["is_late"] for c in cards] == [False, True, False]
    assert cards[0]["organization"] is None


def test_a_move_returns_the_deal_and_what_changed(client, make_org, make_contact, make_deal):
    org = make_org()
    maya = make_contact("Maya Chen", organization_id=org)
    deal = make_deal(organization_id=org, contact_id=maya, stage="negotiation")
    reply = client.post(f"/api/deals/{deal}/move", json={"stage": "won", "after_id": None})
    assert reply.status_code == 200
    body = reply.json()
    assert body["deal"]["stage"] == "won" and body["deal"]["probability"] == 100
    assert body["changes"] == {
        "stage_changed": True,
        "from_stage": "negotiation",
        "to_stage": "won",
        "probability": 100,
        "close_date_set": "2026-12-01",
        "became_customer": {"id": maya, "name": "Maya Chen"},
    }


def test_a_move_within_a_column_changes_only_the_place(client, make_deal):
    a = make_deal("a", stage="proposal", probability=65)
    b = make_deal("b", stage="proposal")
    reply = client.post(f"/api/deals/{b}/move", json={"stage": "proposal", "after_id": a})
    assert reply.json()["changes"]["stage_changed"] is False
    assert reply.json()["deal"]["probability"] == 50
    assert [c["id"] for c in column(board(client), "proposal")["cards"]] == [a, b]


def test_a_move_below_a_card_in_another_column_is_refused(client, make_deal):
    a = make_deal("a", stage="proposal")
    x = make_deal("x", stage="new")
    reply = client.post(f"/api/deals/{x}/move", json={"stage": "negotiation", "after_id": a})
    assert reply.status_code == 422
    assert reply.json()["detail"][0]["field"] == "after_id"
    assert client.post("/api/deals/999/move", json={"stage": "new"}).status_code == 404
