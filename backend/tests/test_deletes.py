"""Deleting keeps linked records, unlinked, and deletes what was logged on the record (DE4)."""


def test_deleting_an_organization_keeps_its_contacts_and_deals(client, make_org, make_contact, make_deal, read):
    org = make_org()
    maya = make_contact(organization_id=org)
    deal = make_deal(organization_id=org, contact_id=maya)
    assert client.get(f"/api/organizations/{org}/delete-impact").json() == {"contacts": 1, "deals": 1}
    assert client.delete(f"/api/organizations/{org}").status_code == 204
    assert read.org(org) is None
    assert read.contact(maya)["organization_id"] is None
    assert read.deal(deal)["organization_id"] is None
    assert read.deal(deal)["contact_id"] == maya
    assert client.get(f"/api/deals/{deal}").json()["organization"] is None


def test_deleting_a_contact_keeps_their_deals_and_their_deals_activities(
    client, make_org, make_contact, make_deal, log_activity, read
):
    org = make_org()
    maya = make_contact(organization_id=org)
    deal = make_deal(organization_id=org, contact_id=maya)
    other = make_deal(organization_id=org, contact_id=maya)
    on_maya = [log_activity(contact_id=maya) for _ in range(3)]
    on_deal = log_activity(deal_id=deal)
    assert client.get(f"/api/contacts/{maya}/delete-impact").json() == {"deals": 2, "activities": 3}
    assert client.delete(f"/api/contacts/{maya}").status_code == 204
    assert read.deal(deal)["contact_id"] is None and read.deal(other)["contact_id"] is None
    remaining = [a["id"] for a in read.activities()]
    assert remaining == [on_deal] and not set(on_maya) & set(remaining)


def test_deleting_a_deal_deletes_its_activities(client, make_deal, make_contact, log_activity, read):
    deal = make_deal()
    maya = make_contact()
    for _ in range(5):
        log_activity(deal_id=deal)
    kept = log_activity(contact_id=maya)
    assert client.get(f"/api/deals/{deal}/delete-impact").json() == {"activities": 5}
    assert client.delete(f"/api/deals/{deal}").status_code == 204
    assert read.deal(deal) is None
    assert [a["id"] for a in read.activities()] == [kept]


def test_deleting_an_activity(client, make_deal, log_activity, read):
    entry = log_activity(deal_id=make_deal())
    assert client.delete(f"/api/activities/{entry}").status_code == 204
    assert read.activities() == []
    assert client.delete(f"/api/activities/{entry}").status_code == 404


def test_counts_of_zero(client, make_org, make_contact, make_deal):
    assert client.get(f"/api/organizations/{make_org()}/delete-impact").json() == {"contacts": 0, "deals": 0}
    assert client.get(f"/api/contacts/{make_contact()}/delete-impact").json() == {"deals": 0, "activities": 0}
    assert client.get(f"/api/deals/{make_deal()}/delete-impact").json() == {"activities": 0}


def test_a_deleted_record_is_404(client, make_org, make_contact, make_deal):
    for kind, make, what in (
        ("organizations", make_org, "Organization"),
        ("contacts", make_contact, "Contact"),
        ("deals", make_deal, "Deal"),
    ):
        record = make()
        assert client.delete(f"/api/{kind}/{record}").status_code == 204
        for path in (f"/api/{kind}/{record}", f"/api/{kind}/{record}/delete-impact", f"/api/{kind}/{record}/timeline"):
            reply = client.get(path)
            assert reply.status_code == 404
            assert reply.json() == {"detail": f"{what} not found"}
        assert client.delete(f"/api/{kind}/{record}").status_code == 404
        assert client.patch(f"/api/{kind}/{record}", json={"name": "x"}).status_code == 404
