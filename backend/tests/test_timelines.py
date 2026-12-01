"""What each timeline shows, following the links as they are now (AC3, AC6, concern 6)."""

from datetime import timedelta

from conftest import NOW


def descriptions(client, path, **params) -> list[str]:
    reply = client.get(path, params=params)
    assert reply.status_code == 200, reply.text
    return [item["description"] for item in reply.json()["items"]]


def test_what_each_timeline_shows(client, make_org, make_contact, make_deal, log_activity):
    org = make_org("Brightwater Clinics")
    other_org = make_org("Halden Freight")
    maya = make_contact("Maya Chen", organization_id=org)
    owen = make_contact("Owen Park", organization_id=org)
    deal = make_deal("Annual subscription", organization_id=org, contact_id=maya)
    elsewhere = make_deal("Halden deal", organization_id=other_org)
    t = lambda minutes: NOW - timedelta(minutes=minutes)  # noqa: E731

    log_activity("on the deal", deal_id=deal, occurred_at=t(5))
    log_activity("with Maya", contact_id=maya, occurred_at=t(4))
    log_activity("with Owen", contact_id=owen, occurred_at=t(3))
    log_activity("on Halden", deal_id=elsewhere, occurred_at=t(2))

    assert descriptions(client, f"/api/deals/{deal}/timeline") == ["on the deal"]
    assert descriptions(client, f"/api/contacts/{maya}/timeline") == ["with Maya", "on the deal"]
    assert descriptions(client, f"/api/contacts/{owen}/timeline") == ["with Owen"]
    # The deal's main contact is at the same organization: the entry still shows once.
    assert descriptions(client, f"/api/organizations/{org}/timeline") == ["with Owen", "with Maya", "on the deal"]
    assert descriptions(client, f"/api/organizations/{other_org}/timeline") == ["on Halden"]


def test_changing_a_deals_main_contact_moves_its_history(client, make_org, make_contact, make_deal, log_activity):
    org = make_org()
    maya = make_contact("Maya Chen", organization_id=org)
    owen = make_contact("Owen Park", organization_id=org)
    deal = make_deal(organization_id=org, contact_id=maya)
    log_activity("on the deal", deal_id=deal)
    assert client.patch(f"/api/deals/{deal}", json={"contact_id": owen}).status_code == 200
    assert descriptions(client, f"/api/contacts/{maya}/timeline") == []
    assert descriptions(client, f"/api/contacts/{owen}/timeline") == ["on the deal"]


def test_a_contact_who_moves_organization_takes_their_history(client, make_org, make_contact, log_activity):
    first, second = make_org("First"), make_org("Second")
    maya = make_contact(organization_id=first)
    log_activity("with Maya", contact_id=maya)
    client.patch(f"/api/contacts/{maya}", json={"organization_id": second})
    assert descriptions(client, f"/api/organizations/{first}/timeline") == []
    assert descriptions(client, f"/api/organizations/{second}/timeline") == ["with Maya"]


def test_newest_first_with_ties_in_a_fixed_order(client, make_deal, log_activity):
    deal = make_deal()
    log_activity("older", deal_id=deal, occurred_at=NOW - timedelta(days=2))
    log_activity("tie one", deal_id=deal, occurred_at=NOW)
    log_activity("tie two", deal_id=deal, occurred_at=NOW)
    log_activity("future", deal_id=deal, occurred_at=NOW + timedelta(days=1))
    assert descriptions(client, f"/api/deals/{deal}/timeline") == ["future", "tie two", "tie one", "older"]


def test_50_entries_then_has_more(client, make_deal, log_activity):
    deal = make_deal()
    for i in range(120):
        log_activity(f"entry {i:03d}", deal_id=deal, occurred_at=NOW - timedelta(minutes=i))
    first = client.get(f"/api/deals/{deal}/timeline").json()
    assert len(first["items"]) == 50 and first["has_more"] is True
    assert first["items"][0]["description"] == "entry 000"
    second = client.get(f"/api/deals/{deal}/timeline", params={"offset": 50}).json()
    assert second["items"][0]["description"] == "entry 050" and second["has_more"] is True
    third = client.get(f"/api/deals/{deal}/timeline", params={"offset": 100}).json()
    assert len(third["items"]) == 20 and third["has_more"] is False


def test_each_item_names_the_record_it_was_logged_on(client, make_org, make_contact, make_deal, log_activity):
    org = make_org()
    maya = make_contact("Maya Chen", organization_id=org)
    deal = make_deal("Brightwater annual subscription", organization_id=org, contact_id=maya)
    log_activity("on the deal", deal_id=deal, occurred_at=NOW - timedelta(minutes=1))
    log_activity("with Maya", contact_id=maya)
    items = client.get(f"/api/contacts/{maya}/timeline").json()["items"]
    assert [i["record"] for i in items] == [
        {"kind": "contact", "id": maya, "name": "Maya Chen"},
        {"kind": "deal", "id": deal, "name": "Brightwater annual subscription"},
    ]


def test_stage_changes_show_in_the_timelines(client, make_org, make_contact, make_deal):
    org = make_org()
    maya = make_contact("Maya Chen", organization_id=org)
    deal = make_deal("Brightwater annual subscription", organization_id=org, contact_id=maya, stage="negotiation")
    client.post(f"/api/deals/{deal}/move", json={"stage": "won", "after_id": None})
    assert descriptions(client, f"/api/contacts/{maya}/timeline") == [
        "Became a customer when Brightwater annual subscription was won",
        "Moved from Negotiation to Won",
    ] or descriptions(client, f"/api/contacts/{maya}/timeline") == [
        "Moved from Negotiation to Won",
        "Became a customer when Brightwater annual subscription was won",
    ]
    kinds = {i["kind"] for i in client.get(f"/api/organizations/{org}/timeline").json()["items"]}
    assert kinds == {"stage_change", "became_customer"}
