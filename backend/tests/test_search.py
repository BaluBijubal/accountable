"""The top bar's search (SH9, criterion 4)."""

from conftest import SAM, bearer


def find(client, q: str) -> dict:
    reply = client.get("/api/search", params={"q": q})
    assert reply.status_code == 200, reply.text
    return reply.json()


def names(found: dict, kind: str) -> list[str]:
    return [hit["name"] for hit in found[kind]]


def test_each_kind_is_found_by_part_of_its_name_in_another_case(client, make_org, make_contact, make_deal):
    org = make_org("Brightwater Clinics", industry="Healthcare")
    make_contact("Maya Brightman", organization_id=org)
    make_deal("Brightwater annual subscription", organization_id=org, stage="proposal")
    make_org("Harbor Foods")
    found = find(client, "BRIGHT")
    assert names(found, "organizations") == ["Brightwater Clinics"]
    assert names(found, "contacts") == ["Maya Brightman"]
    assert names(found, "deals") == ["Brightwater annual subscription"]
    assert names(find(client, "ater cli"), "organizations") == ["Brightwater Clinics"]


def test_accented_letters_ignore_case_too(client, make_org):
    make_org("Élan Vital Café")
    assert names(find(client, "élan"), "organizations") == ["Élan Vital Café"]
    assert names(find(client, "CAFÉ"), "organizations") == ["Élan Vital Café"]


def test_names_that_start_with_the_text_come_first_then_the_rest_each_a_to_z(client, make_org):
    for name in ["Northwind Port", "Port Authority", "Bayport Logistics", "port city"]:
        make_org(name)
    assert names(find(client, "port"), "organizations") == [
        "Port Authority",
        "port city",
        "Bayport Logistics",
        "Northwind Port",
    ]


def test_there_are_at_most_5_of_each(client, make_org, make_contact, make_deal):
    for i in range(7):
        make_org(f"Acme {i}")
        make_contact(f"Acme contact {i}")
        make_deal(f"Acme deal {i}")
    found = find(client, "acme")
    assert names(found, "organizations") == [f"Acme {i}" for i in range(5)]
    assert names(found, "contacts") == [f"Acme contact {i}" for i in range(5)]
    assert names(found, "deals") == [f"Acme deal {i}" for i in range(5)]


def test_percent_and_underscore_match_literally(client, make_org):
    make_org("100% Organic")
    make_org("1000 Oaks")
    make_org("snake_case Ltd")
    make_org("snakeXcase Inc")
    assert names(find(client, "100%"), "organizations") == ["100% Organic"]
    assert names(find(client, "e_c"), "organizations") == ["snake_case Ltd"]


def test_blank_text_finds_nothing(client, make_org):
    make_org("Brightwater Clinics")
    empty = {"organizations": [], "contacts": [], "deals": []}
    assert find(client, "") == empty
    assert find(client, "   ") == empty
    assert client.get("/api/search").json() == empty


def test_each_result_has_its_details(client, make_org, make_contact, make_deal):
    org = make_org("Brightwater Clinics", industry="Healthcare")
    maya = make_contact("Maya Chen", organization_id=org)
    loner = make_contact("Mayall Lone")
    deal = make_deal("Maya's renewal", organization_id=org, stage="negotiation")
    make_org("Mayfield Farms")
    found = find(client, "may")
    assert found["contacts"] == [
        {"id": maya, "name": "Maya Chen", "organization_name": "Brightwater Clinics"},
        {"id": loner, "name": "Mayall Lone", "organization_name": None},
    ]
    assert found["deals"] == [
        {"id": deal, "name": "Maya's renewal", "organization_name": "Brightwater Clinics", "stage": "negotiation"}
    ]
    assert find(client, "bright")["organizations"] == [
        {"id": org, "name": "Brightwater Clinics", "industry": "Healthcare"}
    ]
    assert find(client, "mayfield")["organizations"][0]["industry"] is None


def test_anyone_signed_in_can_search(client, make_org):
    make_org("Brightwater Clinics")
    reply = client.get("/api/search", params={"q": "bright"}, headers=bearer(SAM))
    assert [hit["name"] for hit in reply.json()["organizations"]] == ["Brightwater Clinics"]
