"""Who added each record and who last changed it (PE2, PE3, criterion 3).

Robin Voss adds, through `client`, and Tess Marsh changes, with her own token. Everything a
change does counts as its person's: the automatic entries, and the contact a win makes a customer.
"""

import pytest
from accountable import seed
from conftest import ROBIN, SAM, TESS, bearer
from sqlalchemy import event

ROBIN_ID, TESS_ID = f"local:{ROBIN}", f"local:{TESS}"
AS_TESS = bearer(TESS)


def who(row) -> tuple[str | None, str | None]:
    return row["created_by"], row["updated_by"]


@pytest.fixture
def org(client) -> int:
    return client.post("/api/organizations", json={"name": "Brightwater Clinics"}).json()["id"]


@pytest.fixture
def maya(client, org) -> int:
    return client.post("/api/contacts", json={"name": "Maya Chen", "organization_id": org}).json()["id"]


@pytest.fixture
def deal(client, org, maya) -> int:
    body = {"name": "Brightwater annual", "organization_id": org, "contact_id": maya, "value": 18_500}
    return client.post("/api/deals", json=body).json()["id"]


# ------------------------------------------------------------------ each route


def test_adding_and_changing_an_organization(client, org, read):
    assert who(read.org(org)) == (ROBIN_ID, ROBIN_ID)
    client.patch(f"/api/organizations/{org}", json={"industry": "Healthcare"}, headers=AS_TESS)
    assert who(read.org(org)) == (ROBIN_ID, TESS_ID)
    assert (
        client.get(f"/api/organizations/{org}").json().items()
        >= {"added_by": "Robin Voss", "changed_by": "Tess Marsh"}.items()
    )


def test_adding_and_changing_a_contact(client, maya, read):
    assert who(read.contact(maya)) == (ROBIN_ID, ROBIN_ID)
    client.patch(f"/api/contacts/{maya}", json={"job_title": "Director"}, headers=AS_TESS)
    assert who(read.contact(maya)) == (ROBIN_ID, TESS_ID)
    detail = client.get(f"/api/contacts/{maya}").json()
    assert (detail["added_by"], detail["changed_by"]) == ("Robin Voss", "Tess Marsh")


def test_adding_and_changing_a_deal(client, deal, read):
    assert who(read.deal(deal)) == (ROBIN_ID, ROBIN_ID)
    client.patch(f"/api/deals/{deal}", json={"value": 20_000}, headers=AS_TESS)
    assert who(read.deal(deal)) == (ROBIN_ID, TESS_ID)
    detail = client.get(f"/api/deals/{deal}").json()
    assert (detail["added_by"], detail["changed_by"]) == ("Robin Voss", "Tess Marsh")


def test_logging_and_changing_an_activity(client, maya, read):
    logged = client.post("/api/activities", json={"description": "Called", "contact_id": maya}).json()
    assert logged["added_by"] == "Robin Voss"
    client.patch(f"/api/activities/{logged['id']}", json={"follow_up_date": "2026-12-08"}, headers=AS_TESS)
    client.patch(f"/api/activities/{logged['id']}", json={"done": True}, headers=AS_TESS)
    [entry] = read.activities(contact_id=maya)
    assert who(entry) == (ROBIN_ID, TESS_ID)


def test_a_person_without_a_display_name_shows_as_their_email(client, org):
    client.patch(f"/api/organizations/{org}", json={"website": "brightwater.example"}, headers=bearer(SAM))
    assert client.get(f"/api/organizations/{org}").json()["changed_by"] == SAM


# ------------------------------------------------------------------ everything a change does


def test_a_move_records_the_person_and_its_entry_is_theirs(client, deal, read):
    client.post(f"/api/deals/{deal}/move", json={"stage": "qualified"}, headers=AS_TESS)
    assert who(read.deal(deal)) == (ROBIN_ID, TESS_ID)
    [entry] = read.activities(deal_id=deal)
    assert entry["kind"] == "stage_change" and who(entry) == (TESS_ID, TESS_ID)


def test_a_move_within_a_column_records_the_person(client, org, deal, read):
    other = client.post("/api/deals", json={"name": "Second", "organization_id": org, "value": 1}).json()["id"]
    client.post(f"/api/deals/{deal}/move", json={"stage": "new", "after_id": other}, headers=AS_TESS)
    assert who(read.deal(deal)) == (ROBIN_ID, TESS_ID)
    assert read.activities(deal_id=deal) == []


def test_a_stage_change_in_the_form_records_the_person(client, deal, read):
    client.patch(f"/api/deals/{deal}", json={"stage": "proposal"}, headers=AS_TESS)
    assert who(read.deal(deal)) == (ROBIN_ID, TESS_ID)
    [entry] = read.activities(deal_id=deal)
    assert who(entry) == (TESS_ID, TESS_ID)


def test_a_win_makes_the_main_contact_a_customer_in_the_winners_name(client, deal, maya, read):
    client.post(f"/api/deals/{deal}/move", json={"stage": "won"}, headers=AS_TESS)
    contact = read.contact(maya)
    assert contact["status"] == "customer" and who(contact) == (ROBIN_ID, TESS_ID)
    [became] = read.activities(contact_id=maya)
    assert became["kind"] == "became_customer" and who(became) == (TESS_ID, TESS_ID)


def test_a_deal_added_straight_into_won_makes_its_contact_a_customer_in_the_adders_name(client, org, maya, read):
    body = {"name": "Won at once", "organization_id": org, "contact_id": maya, "value": 5_000, "stage": "won"}
    client.post("/api/deals", json=body, headers=AS_TESS)
    assert who(read.contact(maya)) == (ROBIN_ID, TESS_ID)
    [became] = read.activities(contact_id=maya)
    assert who(became) == (TESS_ID, TESS_ID)


def test_links_cleared_by_a_delete_change_nothing(client, org, maya, deal, read):
    client.delete(f"/api/organizations/{org}", headers=AS_TESS)
    assert who(read.contact(maya)) == (ROBIN_ID, ROBIN_ID)
    assert who(read.deal(deal)) == (ROBIN_ID, ROBIN_ID)
    client.delete(f"/api/contacts/{maya}", headers=AS_TESS)
    assert who(read.deal(deal)) == (ROBIN_ID, ROBIN_ID)


def test_a_request_cant_say_who_added_or_changed_a_record(client, org, read):
    sneaky = {"created_by": TESS_ID, "updated_by": TESS_ID, "added_by": "Tess Marsh"}
    made = client.post("/api/organizations", json={"name": "Northwind", **sneaky}).json()["id"]
    assert who(read.org(made)) == (ROBIN_ID, ROBIN_ID)
    client.patch(f"/api/organizations/{org}", json={"notes": "x", **sneaky})
    assert who(read.org(org)) == (ROBIN_ID, ROBIN_ID)


# ------------------------------------------------------------------ the names on screen


def test_the_sample_data_reads_back_as_nobody(client, engine):
    seed.load(engine)
    org = client.get("/api/organizations").json()["items"][0]["id"]
    assert client.get(f"/api/organizations/{org}").json().items() >= {"added_by": None, "changed_by": None}.items()
    entries = client.get(f"/api/organizations/{org}/timeline").json()["items"]
    assert entries and all(e["added_by"] is None for e in entries)
    assert all(r["added_by"] is None for r in client.get("/api/dashboard").json()["recent"])


def test_timeline_and_recent_activity_entries_name_who_added_them(client, deal):
    client.post("/api/activities", json={"description": "Sent the proposal", "deal_id": deal}, headers=AS_TESS)
    client.post(f"/api/deals/{deal}/move", json={"stage": "qualified"})
    timeline = client.get(f"/api/deals/{deal}/timeline").json()["items"]
    assert [(e["description"], e["added_by"]) for e in timeline] == [
        ("Moved from New to Qualified", "Robin Voss"),
        ("Sent the proposal", "Tess Marsh"),
    ]
    recent = client.get("/api/dashboard").json()["recent"]
    assert [(r["description"], r["added_by"]) for r in recent] == [
        ("Moved from New to Qualified", "Robin Voss"),
        ("Sent the proposal", "Tess Marsh"),
    ]


@pytest.mark.parametrize("section", ["organizations", "contacts", "deals"])
def test_a_record_deleted_while_its_page_is_read_shows_as_it_was_read(client, org, maya, deal, section):
    """On Postgres each query sees what's committed when it starts, so a teammate's delete can land
    between two queries of one request. SQLite reads from one snapshot, so the test deletes the row
    on the request's own connection, straight after the first query that reads it."""
    record = {"organizations": org, "contacts": maya, "deals": deal}[section]
    table = section
    deleted: list[bool] = []

    def teammate_deletes_it(conn, _cursor, statement: str, *_) -> None:
        if not deleted and statement.lstrip().startswith("SELECT") and f"FROM {table}" in statement:
            deleted.append(True)
            conn.connection.dbapi_connection.execute(f"DELETE FROM {table} WHERE id = ?", (record,))

    engine = client.app.state.engine
    event.listen(engine, "after_cursor_execute", teammate_deletes_it)
    try:
        reply = client.get(f"/api/{section}/{record}")
    finally:
        event.remove(engine, "after_cursor_execute", teammate_deletes_it)
    assert deleted
    assert reply.status_code == 200
    assert reply.json()["id"] == record
    assert reply.json()["added_by"] == "Robin Voss"
    assert client.get(f"/api/{section}/{record}").status_code == 404
