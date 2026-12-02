"""Search, sort and paging for the three tables (TB2 to TB4, TB6)."""

from datetime import date

import pytest


def names(reply) -> list[str]:
    return [item["name"] for item in reply.json()["items"]]


def get(client, path, **params):
    reply = client.get(path, params=params)
    assert reply.status_code == 200, reply.text
    return reply


# ------------------------------------------------------------------ search


@pytest.fixture
def orgs(make_org):
    make_org("Brightwater Clinics", industry="Healthcare", website="https://www.brightwater.com")
    make_org("Halden Freight", industry="Logistics", website=None)
    make_org("100% Organic_Foods", industry="Retail")
    make_org("Kestrel Manufacturing", industry=None, website="kestrel.example")


@pytest.mark.parametrize(
    "q, expected",
    [
        ("bright", ["Brightwater Clinics"]),
        ("WATER", ["Brightwater Clinics"]),
        ("logist", ["Halden Freight"]),
        ("kestrel.ex", ["Kestrel Manufacturing"]),
        ("%", ["100% Organic_Foods"]),
        ("_", ["100% Organic_Foods"]),
        ("n_", []),  # a wildcard "_" would match "n " in "Halden Freight"
        ("  freight  ", ["Halden Freight"]),
        ("", ["100% Organic_Foods", "Brightwater Clinics", "Halden Freight", "Kestrel Manufacturing"]),
    ],
)
def test_organization_search(client, orgs, q, expected):
    assert names(get(client, "/api/organizations", q=q)) == expected


def test_contact_search_covers_every_listed_field(client, make_org, make_contact):
    org = make_org("Brightwater Clinics")
    make_contact(
        "Maya Chen", organization_id=org, email="maya@bw.com", phone="(415) 555-0101", job_title="Operations Director"
    )
    make_contact("Owen Park", email="owen@park.com", phone="(206) 555-0199", job_title="Owner")
    for q, expected in [
        ("maya", ["Maya Chen"]),
        ("@PARK", ["Owen Park"]),
        ("555-0101", ["Maya Chen"]),
        ("operations", ["Maya Chen"]),
        ("brightwater", ["Maya Chen"]),
        ("o", ["Maya Chen", "Owen Park"]),
    ]:
        assert names(get(client, "/api/contacts", q=q)) == expected, q


def test_deal_search_covers_name_organization_and_main_contact(client, make_org, make_contact, make_deal):
    org = make_org("Brightwater Clinics")
    maya = make_contact("Maya Chen", organization_id=org)
    make_deal("Annual subscription", organization_id=org, contact_id=maya)
    make_deal("Setup project", organization_id=make_org("Halden Freight"))
    assert names(get(client, "/api/deals", q="SETUP")) == ["Setup project"]
    assert names(get(client, "/api/deals", q="brightwater")) == ["Annual subscription"]
    assert names(get(client, "/api/deals", q="chen")) == ["Annual subscription"]


# ------------------------------------------------------------------ sorting


def test_organizations_sort_by_every_column_both_ways(client, make_org, make_contact, make_deal):
    a = make_org("apple Co", industry="Retail", website="https://a.com")
    b = make_org("Banana Ltd", industry="Healthcare", website=None)
    c = make_org("Cherry Inc", industry=None, website="https://c.com")
    make_contact("One", organization_id=b)
    make_contact("Two", organization_id=b)
    make_contact("Three", organization_id=c)
    make_deal("x", organization_id=c, value=5000)
    make_deal("y", organization_id=c, value=7000)
    make_deal("z", organization_id=a, value=50000)
    make_deal("won", organization_id=b, value=90000, stage="won")

    def order(sort, direction):
        return names(get(client, "/api/organizations", sort=sort, dir=direction))

    assert order("name", "asc") == ["apple Co", "Banana Ltd", "Cherry Inc"]  # case doesn't matter
    assert order("name", "desc") == ["Cherry Inc", "Banana Ltd", "apple Co"]
    assert order("industry", "asc") == ["Banana Ltd", "apple Co", "Cherry Inc"]  # blank last
    assert order("industry", "desc") == ["apple Co", "Banana Ltd", "Cherry Inc"]  # blank last both ways
    assert order("website", "asc") == ["apple Co", "Cherry Inc", "Banana Ltd"]
    assert order("website", "desc") == ["Cherry Inc", "apple Co", "Banana Ltd"]
    assert order("contacts", "desc") == ["Banana Ltd", "Cherry Inc", "apple Co"]
    assert order("open_deals", "desc") == ["Cherry Inc", "apple Co", "Banana Ltd"]
    assert order("open_value", "desc") == ["apple Co", "Cherry Inc", "Banana Ltd"]
    assert order("open_value", "asc") == ["Banana Ltd", "Cherry Inc", "apple Co"]


def test_organization_rows_carry_their_figures(client, make_org, make_contact, make_deal):
    org = make_org("Brightwater Clinics")
    make_contact("Maya Chen", organization_id=org)
    make_deal("Open one", organization_id=org, value=10_000, stage="proposal")
    make_deal("Open two", organization_id=org, value=2_500)
    make_deal("Won", organization_id=org, value=99_000, stage="won")
    make_deal("Lost", organization_id=org, value=1_000, stage="lost")
    row = get(client, "/api/organizations").json()["items"][0]
    assert (row["contact_count"], row["open_count"], row["open_value"]) == (1, 2, 12_500)


def test_contacts_sort_by_every_column(client, make_org, make_contact):
    a, b = make_org("Acme"), make_org("Zenith")
    make_contact("ann Lee", organization_id=b, job_title="Owner", email="z@x.com", phone="3", status="customer")
    make_contact("Bob Ray", organization_id=a, job_title=None, email="a@x.com", phone="1", status="lead")
    make_contact("Cal Fox", organization_id=None, job_title="CFO", email=None, phone=None, status="qualified")

    def order(sort, direction="asc"):
        return names(get(client, "/api/contacts", sort=sort, dir=direction))

    assert order("name") == ["ann Lee", "Bob Ray", "Cal Fox"]
    assert order("organization") == ["Bob Ray", "ann Lee", "Cal Fox"]
    assert order("organization", "desc") == ["ann Lee", "Bob Ray", "Cal Fox"]
    assert order("job_title") == ["Cal Fox", "ann Lee", "Bob Ray"]
    assert order("email") == ["Bob Ray", "ann Lee", "Cal Fox"]
    assert order("phone", "desc") == ["ann Lee", "Bob Ray", "Cal Fox"]
    assert order("status") == ["Bob Ray", "Cal Fox", "ann Lee"]  # Lead, Qualified, Customer
    assert order("status", "desc") == ["ann Lee", "Cal Fox", "Bob Ray"]


def test_deals_sort_by_every_column_and_default_to_close_date(client, make_org, make_contact, make_deal):
    a, z = make_org("Acme"), make_org("Zenith")
    amy = make_contact("Amy", organization_id=a)
    zed = make_contact("Zed", organization_id=z)
    make_deal("b deal", organization_id=a, contact_id=amy, stage="won", value=300, close_date=date(2026, 11, 1))
    make_deal("A deal", organization_id=z, contact_id=zed, stage="proposal", value=100, close_date=date(2027, 1, 5))
    make_deal("C deal", organization_id=z, stage="new", value=200, probability=40, close_date=None)

    def order(sort=None, direction="asc"):
        params = {"dir": direction}
        if sort:
            params["sort"] = sort
        return names(get(client, "/api/deals", **params))

    assert order() == ["b deal", "A deal", "C deal"]  # close date, soonest first, blank last
    assert order("close_date", "desc") == ["A deal", "b deal", "C deal"]
    assert order("name") == ["A deal", "b deal", "C deal"]
    assert order("organization") == ["b deal", "A deal", "C deal"]
    assert order("contact") == ["b deal", "A deal", "C deal"]
    assert order("contact", "desc") == ["A deal", "b deal", "C deal"]
    assert order("stage") == ["C deal", "A deal", "b deal"]  # New, Proposal, Won
    assert order("stage", "desc") == ["b deal", "A deal", "C deal"]
    assert order("value", "desc") == ["b deal", "C deal", "A deal"]
    assert order("probability") == ["C deal", "A deal", "b deal"]


def test_id_breaks_ties_so_pages_are_stable(client, make_org):
    ids = [make_org("Same", industry="X") for _ in range(30)]
    first = get(client, "/api/organizations", sort="industry", page=1).json()["items"]
    second = get(client, "/api/organizations", sort="industry", page=2).json()["items"]
    assert [r["id"] for r in first + second] == ids
    desc = get(client, "/api/organizations", sort="industry", dir="desc").json()["items"]
    assert [r["id"] for r in desc] == ids[:25]


def test_an_unknown_sort_falls_back_to_the_default(client, make_org):
    make_org("B")
    make_org("A")
    assert names(get(client, "/api/organizations", sort="nonsense")) == ["A", "B"]


# ------------------------------------------------------------------ paging


def test_25_to_a_page_with_the_total(client, make_org):
    for i in range(60):
        make_org(f"Org {i:02d}")
    first = get(client, "/api/organizations").json()
    assert (len(first["items"]), first["total"], first["page"], first["page_size"]) == (25, 60, 1, 25)
    third = get(client, "/api/organizations", page=3).json()
    assert [r["name"] for r in third["items"]] == [f"Org {i}" for i in range(50, 60)]
    assert third["page"] == 3


def test_a_page_past_the_end_returns_the_last_page(client, make_org):
    for i in range(30):
        make_org(f"Org {i:02d}")
    reply = get(client, "/api/organizations", page=9).json()
    assert reply["page"] == 2 and len(reply["items"]) == 5
    assert get(client, "/api/organizations", page=0).json()["page"] == 1


def test_no_records_is_page_one_of_nothing(client):
    reply = get(client, "/api/deals").json()
    assert reply == {"items": [], "total": 0, "page": 1, "page_size": 25}


# ------------------------------------------------------------------ the status filter


def test_the_status_filter_works_with_the_search_and_counts_ignore_it(client, make_contact):
    make_contact("Maya Chen", status="customer")
    make_contact("Mark Chen", status="lead")
    make_contact("Mia Park", status="lead")
    make_contact("Owen Park", status="qualified")

    reply = get(client, "/api/contacts", status="lead").json()
    assert [r["name"] for r in reply["items"]] == ["Mark Chen", "Mia Park"]
    assert reply["total"] == 2
    assert reply["status_counts"] == {"all": 4, "lead": 2, "qualified": 1, "customer": 1}

    reply = get(client, "/api/contacts", status="lead", q="chen").json()
    assert [r["name"] for r in reply["items"]] == ["Mark Chen"]
    assert reply["status_counts"] == {"all": 2, "lead": 1, "qualified": 0, "customer": 1}


def test_contact_rows_include_their_organization(client, make_org, make_contact):
    org = make_org("Brightwater Clinics")
    make_contact("Maya Chen", organization_id=org)
    make_contact("Owen Park")
    rows = get(client, "/api/contacts").json()["items"]
    assert rows[0]["organization"] == {"id": org, "name": "Brightwater Clinics"}
    assert rows[1]["organization"] is None


def test_deal_rows_include_organization_contact_expected_and_late(client, make_org, make_contact, make_deal):
    org = make_org("Brightwater Clinics")
    maya = make_contact("Maya Chen", organization_id=org)
    make_deal(
        "Late one",
        organization_id=org,
        contact_id=maya,
        stage="proposal",
        value=12_345,
        probability=25,
        close_date=date(2026, 11, 30),
    )
    row = get(client, "/api/deals").json()["items"][0]
    assert row["organization"] == {"id": org, "name": "Brightwater Clinics"}
    assert row["contact"] == {"id": maya, "name": "Maya Chen"}
    assert row["expected"] == 3_086
    assert row["is_late"] is True


def test_options_for_the_pickers(client, make_org, make_contact):
    bright = make_org("Brightwater Clinics")
    make_org("Albright Foods")
    for i in range(25):
        make_org(f"Zeta {i:02d}")
    make_contact("Maya Chen", organization_id=bright)
    make_contact("Mark Chen")
    reply = get(client, "/api/organizations/options", q="bright").json()
    assert [o["name"] for o in reply] == ["Brightwater Clinics", "Albright Foods"]  # starts-with first
    assert len(get(client, "/api/organizations/options").json()) == 20
    assert [o["name"] for o in get(client, "/api/contacts/options", q="chen", organization_id=bright).json()] == [
        "Maya Chen"
    ]


def test_industries_lists_the_ones_in_use(client, make_org):
    make_org("A", industry="Retail")
    make_org("B", industry="healthcare")
    make_org("C", industry="Retail")
    make_org("D", industry=None)
    assert get(client, "/api/organizations/industries").json() == ["healthcare", "Retail"]
