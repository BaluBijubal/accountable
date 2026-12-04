"""Logging, ticking Done and editing activities (AC1, AC4, AC5)."""

from datetime import date, datetime

from conftest import NOW


def errors(reply) -> dict[str, str]:
    assert reply.status_code == 422, reply.text
    return {e["field"]: e["message"] for e in reply.json()["detail"]}


def test_logging_needs_a_description_and_starts_at_now(client, make_deal, read):
    deal = make_deal()
    assert errors(client.post("/api/activities", json={"deal_id": deal})) == {"description": "Enter a description"}
    assert errors(client.post("/api/activities", json={"deal_id": deal, "description": "   "})) == {
        "description": "Enter a description"
    }
    reply = client.post(
        "/api/activities", json={"deal_id": deal, "description": "Called about pricing", "type": "call"}
    )
    assert reply.status_code == 201
    body = reply.json()
    assert body["occurred_at"] == NOW.isoformat()
    assert (body["type"], body["kind"], body["done"], body["follow_up_date"]) == ("call", "logged", False, None)
    assert body["record"]["kind"] == "deal" and body["record"]["id"] == deal


def test_type_starts_at_note(client, make_contact):
    reply = client.post("/api/activities", json={"contact_id": make_contact(), "description": "x"})
    assert reply.json()["type"] == "note"


def test_logging_needs_exactly_one_link(client, make_deal, make_contact):
    deal, maya = make_deal(), make_contact()
    for links in ({}, {"deal_id": deal, "contact_id": maya}):
        assert errors(client.post("/api/activities", json={"description": "x", **links})) == {
            "record": "Log the activity on one contact or one deal"
        }
    assert errors(client.post("/api/activities", json={"description": "x", "deal_id": 999})) == {
        "deal_id": "That deal no longer exists"
    }


def test_a_given_time_is_kept(client, make_contact):
    reply = client.post(
        "/api/activities",
        json={"contact_id": make_contact(), "description": "Lunch", "occurred_at": "2026-11-28T12:30:00"},
    )
    assert reply.json()["occurred_at"] == "2026-11-28T12:30:00"


def test_a_time_from_another_zone_is_kept_as_the_teams_time(client, make_contact):
    # As when someone in Berlin sends 11 a.m. their time: the team's clock may read otherwise.
    sent = "2026-11-28T11:00:00+01:00"
    team = datetime.fromisoformat(sent).astimezone().replace(tzinfo=None).isoformat()
    body = {"contact_id": make_contact(), "description": "Lunch", "occurred_at": sent}
    entry = client.post("/api/activities", json=body).json()
    assert entry["occurred_at"] == team
    edited = client.patch(f"/api/activities/{entry['id']}", json={"occurred_at": sent})
    assert edited.json()["occurred_at"] == team


def test_done_needs_a_follow_up_date(client, make_contact):
    maya = make_contact()
    assert errors(client.post("/api/activities", json={"contact_id": maya, "description": "x", "done": True})) == {
        "done": "Add a follow-up date before ticking Done"
    }
    entry = client.post("/api/activities", json={"contact_id": maya, "description": "x"}).json()
    assert errors(client.patch(f"/api/activities/{entry['id']}", json={"done": True})) == {
        "done": "Add a follow-up date before ticking Done"
    }
    reply = client.patch(f"/api/activities/{entry['id']}", json={"follow_up_date": "2026-12-04", "done": True})
    assert reply.status_code == 200
    assert (reply.json()["follow_up_date"], reply.json()["done"]) == ("2026-12-04", True)


def test_clearing_the_follow_up_date_clears_done(client, make_contact, log_activity, read):
    entry = log_activity(contact_id=make_contact(), follow_up_date=date(2026, 12, 3), done=True)
    reply = client.patch(f"/api/activities/{entry}", json={"follow_up_date": None})
    assert reply.status_code == 200
    assert (reply.json()["follow_up_date"], reply.json()["done"]) == (None, False)


def test_ticking_and_unticking_done(client, make_deal, log_activity):
    entry = log_activity(deal_id=make_deal(), follow_up_date=date(2026, 12, 3))
    assert client.patch(f"/api/activities/{entry}", json={"done": True}).json()["done"] is True
    assert client.patch(f"/api/activities/{entry}", json={"done": False}).json()["done"] is False


def test_an_edited_automatic_entry_keeps_its_kind(client, make_deal, log_activity, read):
    entry = log_activity("Moved from Proposal to Negotiation", deal_id=make_deal(), kind="stage_change", type="note")
    reply = client.patch(
        f"/api/activities/{entry}",
        json={"description": "Moved to Negotiation after the demo", "type": "call", "kind": "logged"},
    )
    assert reply.status_code == 200
    body = reply.json()
    assert (body["kind"], body["type"], body["description"]) == (
        "stage_change",
        "call",
        "Moved to Negotiation after the demo",
    )


def test_edits_and_deletes(client, make_contact, log_activity, read):
    entry = log_activity("First", contact_id=make_contact())
    reply = client.patch(
        f"/api/activities/{entry}",
        json={"description": "Second", "occurred_at": "2026-11-30T09:15:00", "type": "email"},
    )
    assert reply.status_code == 200
    saved = read.activities()[0]
    assert (saved["description"], saved["occurred_at"], saved["type"]) == (
        "Second",
        datetime(2026, 11, 30, 9, 15),
        "email",
    )
    assert errors(client.patch(f"/api/activities/{entry}", json={"description": ""})) == {
        "description": "Enter a description"
    }
    assert client.delete(f"/api/activities/{entry}").status_code == 204
    assert client.patch(f"/api/activities/{entry}", json={"description": "x"}).status_code == 404
