"""Required fields, numbers, email and the organization rules, with their messages (FM1 to FM6)."""

import pytest


def errors(reply) -> dict[str, str]:
    assert reply.status_code == 422, reply.text
    return {e["field"]: e["message"] for e in reply.json()["detail"]}


# ------------------------------------------------------------------ signed out


def test_signed_out_is_a_401_asking_to_sign_in(client):
    reply = client.post("/api/organizations", json={}, headers={"Authorization": ""})
    assert reply.status_code == 401
    assert reply.json() == {"detail": "Sign in to continue"}
    assert reply.headers["www-authenticate"] == "Bearer"


# ------------------------------------------------------------------ required


def test_a_new_deal_needs_a_name_an_organization_and_a_value(client):
    assert errors(client.post("/api/deals", json={})) == {
        "name": "Enter a name",
        "organization_id": "Choose an organization",
        "value": "Enter a value",
    }
    assert errors(client.post("/api/deals", json={"name": " ", "organization_id": None, "value": None})) == {
        "name": "Enter a name",
        "organization_id": "Choose an organization",
        "value": "Enter a value",
    }


def test_organizations_and_contacts_need_a_name(client):
    assert errors(client.post("/api/organizations", json={"website": "x"})) == {"name": "Enter a name"}
    assert errors(client.post("/api/contacts", json={"name": ""})) == {"name": "Enter a name"}


def test_a_name_cant_be_cleared_on_an_edit(client, make_org, make_contact, make_deal):
    assert errors(client.patch(f"/api/organizations/{make_org()}", json={"name": None})) == {"name": "Enter a name"}
    assert errors(client.patch(f"/api/contacts/{make_contact()}", json={"name": ""})) == {"name": "Enter a name"}
    assert errors(client.patch(f"/api/deals/{make_deal()}", json={"value": None})) == {"value": "Enter a value"}


def test_names_and_notes_have_limits(client):
    assert errors(client.post("/api/organizations", json={"name": "x" * 201})) == {
        "name": "Use 200 characters or fewer"
    }
    assert client.post("/api/organizations", json={"name": "x" * 200}).status_code == 201
    assert errors(client.post("/api/organizations", json={"name": "x", "notes": "y" * 10_001})) == {
        "notes": "Use 10,000 characters or fewer"
    }


def test_blank_optional_fields_are_saved_empty(client):
    body = client.post(
        "/api/organizations", json={"name": "  Acme  ", "website": " ", "industry": "", "notes": ""}
    ).json()
    assert (body["name"], body["website"], body["industry"], body["notes"]) == ("Acme", None, None, None)


# ------------------------------------------------------------------ numbers


@pytest.fixture
def org(make_org):
    return make_org()


@pytest.mark.parametrize("value", [-1, 12.5, "12,500", "abc", 1_000_000_001])
def test_values_are_whole_dollars_from_0_to_the_cap(client, org, value):
    assert errors(client.post("/api/deals", json={"name": "D", "organization_id": org, "value": value})) == {
        "value": "Enter a whole number of dollars, from $0 to $1,000,000,000"
    }


@pytest.mark.parametrize("value", [0, 12_500, 1_000_000_000])
def test_values_in_range_are_saved(client, org, value):
    assert (
        client.post("/api/deals", json={"name": "D", "organization_id": org, "value": value}).json()["value"] == value
    )


@pytest.mark.parametrize("probability, ok", [(-1, False), (0, True), (100, True), (101, False), (12.5, False)])
def test_a_probability_from_0_to_100(client, org, probability, ok):
    reply = client.post(
        "/api/deals", json={"name": "D", "organization_id": org, "value": 1, "probability": probability}
    )
    if ok:
        assert reply.json()["probability"] == probability
    else:
        assert errors(reply) == {"probability": "Enter a whole number from 0 to 100"}


def test_a_stage_must_be_one_of_the_six(client, org):
    assert errors(
        client.post("/api/deals", json={"name": "D", "organization_id": org, "value": 1, "stage": "closed"})
    ) == {"stage": "Choose a stage"}


# ------------------------------------------------------------------ email


@pytest.mark.parametrize(
    "email, ok", [("maya@bw.com", True), ("maya", False), ("maya@bw", False), ("a b@c.com", False), ("", True)]
)
def test_an_email_has_to_look_like_one(client, email, ok):
    reply = client.post("/api/contacts", json={"name": "Maya", "email": email})
    if ok:
        assert reply.status_code == 201
    else:
        assert errors(reply) == {"email": "Enter an email address like name@example.com"}


def test_a_new_contact_starts_as_a_lead(client):
    assert client.post("/api/contacts", json={"name": "Maya"}).json()["status"] == "lead"


# ------------------------------------------------------------------ organizations and main contacts


def test_a_main_contact_from_another_organization_is_refused(client, make_org, make_contact):
    bright, halden = make_org("Brightwater"), make_org("Halden")
    owen = make_contact("Owen", organization_id=halden)
    loner = make_contact("Loner")
    for contact in (owen, loner):
        reply = client.post(
            "/api/deals", json={"name": "D", "organization_id": bright, "value": 1, "contact_id": contact}
        )
        assert errors(reply) == {"contact_id": "Choose a contact at this organization"}


def test_changing_the_organization_clears_the_main_contact(client, make_org, make_contact, make_deal):
    bright, halden = make_org("Brightwater"), make_org("Halden")
    maya = make_contact("Maya", organization_id=bright)
    deal = make_deal(organization_id=bright, contact_id=maya)
    body = client.patch(f"/api/deals/{deal}", json={"organization_id": halden}).json()
    assert (body["organization_id"], body["contact_id"]) == (halden, None)


def test_changing_the_organization_with_a_contact_there_keeps_both(client, make_org, make_contact, make_deal):
    bright, halden = make_org("Brightwater"), make_org("Halden")
    maya = make_contact("Maya", organization_id=bright)
    owen = make_contact("Owen", organization_id=halden)
    deal = make_deal(organization_id=bright, contact_id=maya)
    body = client.patch(f"/api/deals/{deal}", json={"organization_id": halden, "contact_id": owen}).json()
    assert (body["organization_id"], body["contact_id"]) == (halden, owen)


def test_changing_the_organization_clears_the_same_contact_sent_back(client, make_org, make_contact, make_deal):
    """The form sends every field, so the old main contact comes back with the new organization."""
    bright, halden = make_org("Brightwater"), make_org("Halden")
    maya = make_contact("Maya", organization_id=bright)
    deal = make_deal(organization_id=bright, contact_id=maya)
    reply = client.patch(f"/api/deals/{deal}", json={"organization_id": halden, "contact_id": maya})
    assert reply.status_code == 200
    assert (reply.json()["organization_id"], reply.json()["contact_id"]) == (halden, None)


def test_changing_the_organization_to_where_the_main_contact_moved_keeps_them(
    client, make_org, make_contact, make_deal
):
    bright, halden = make_org("Brightwater"), make_org("Halden")
    maya = make_contact("Maya", organization_id=bright)
    # Maya is the main contact on two deals at Brightwater, then moves to Halden.
    deals = [make_deal(name=f"Deal {n}", organization_id=bright, contact_id=maya) for n in (1, 2)]
    client.patch(f"/api/contacts/{maya}", json={"organization_id": halden})
    # Moving each deal to Halden keeps her, whether or not the request sends her back.
    for deal, body in zip(deals, ({"organization_id": halden}, {"organization_id": halden, "contact_id": maya})):
        reply = client.patch(f"/api/deals/{deal}", json=body)
        assert reply.status_code == 200
        assert (reply.json()["organization_id"], reply.json()["contact_id"]) == (halden, maya)


def test_a_main_contact_who_moves_organization_stays_on_the_deal(client, make_org, make_contact, make_deal):
    bright, halden = make_org("Brightwater"), make_org("Halden")
    maya = make_contact("Maya", organization_id=bright)
    deal = make_deal(organization_id=bright, contact_id=maya)
    client.patch(f"/api/contacts/{maya}", json={"organization_id": halden})
    reply = client.patch(f"/api/deals/{deal}", json={"name": "Renamed", "contact_id": maya, "organization_id": bright})
    assert reply.status_code == 200 and reply.json()["contact_id"] == maya


def test_an_existing_deal_with_no_organization_saves(client, make_org, make_deal):
    org = make_org()
    deal = make_deal(organization_id=org)
    client.delete(f"/api/organizations/{org}")
    reply = client.patch(f"/api/deals/{deal}", json={"name": "Fixed", "value": 999, "organization_id": None})
    assert reply.status_code == 200
    assert (reply.json()["name"], reply.json()["value"], reply.json()["organization"]) == ("Fixed", 999, None)


def test_a_deal_with_an_organization_cant_drop_it(client, make_org, make_deal):
    deal = make_deal(organization_id=make_org())
    assert errors(client.patch(f"/api/deals/{deal}", json={"organization_id": None})) == {
        "organization_id": "Choose an organization"
    }


def test_a_missing_organization_is_refused(client):
    assert errors(client.post("/api/deals", json={"name": "D", "organization_id": 999, "value": 1})) == {
        "organization_id": "That organization no longer exists"
    }
    assert errors(client.post("/api/contacts", json={"name": "C", "organization_id": 999})) == {
        "organization_id": "That organization no longer exists"
    }


def test_a_won_close_date_after_today_is_refused(client, org):
    reply = client.post(
        "/api/deals", json={"name": "D", "organization_id": org, "value": 1, "stage": "won", "close_date": "2026-12-02"}
    )
    assert errors(reply) == {"close_date": "A won or lost deal can't close after today"}


def test_a_new_deal_goes_to_the_top_of_its_column(client, org, read):
    first = client.post(
        "/api/deals", json={"name": "First", "organization_id": org, "value": 1, "stage": "proposal"}
    ).json()
    second = client.post(
        "/api/deals", json={"name": "Second", "organization_id": org, "value": 1, "stage": "proposal"}
    ).json()
    assert read.column("proposal") == [second["id"], first["id"]]
