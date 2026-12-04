"""The sample data keeps its promises (SD2 to SD8), and the reset command asks first (RN4)."""

from collections import Counter
from datetime import date, datetime, timedelta

import pytest
from accountable import clock, seed
from accountable.db import activities, contacts, deals, organizations, people, transaction
from accountable.stages import OPEN_STAGES, PROGRESS, STAGE_NAMES, further
from conftest import NOW, TODAY
from sqlalchemy import insert, select


def rows(engine, table):
    with transaction(engine, write=False) as c:
        return [dict(r) for r in c.execute(select(table)).mappings()]


@pytest.fixture
def seeded(engine):
    seed.load(engine)
    return {
        "orgs": rows(engine, organizations),
        "contacts": rows(engine, contacts),
        "deals": rows(engine, deals),
        "activities": rows(engine, activities),
    }


def months_back(day: date, n: int) -> date:
    return seed.month_start(day, n)


# ------------------------------------------------------------------ promises


def test_organizations(seeded):
    orgs = seeded["orgs"]
    assert 25 <= len(orgs) <= 35
    assert len({o["industry"] for o in orgs}) >= 8
    assert any(o["website"] is None for o in orgs)
    assert any(o["notes"] is None for o in orgs)
    assert sum(o["website"] is None or o["notes"] is None for o in orgs) < len(orgs) / 2
    assert len({o["name"] for o in orgs}) == len(orgs)


def test_contacts_at_every_status(seeded):
    people = seeded["contacts"]
    assert 80 <= len(people) <= 100
    statuses = Counter(c["status"] for c in people)
    assert set(statuses) == {"lead", "qualified", "customer"}
    assert all(n >= 5 for n in statuses.values())
    assert 1 <= sum(c["organization_id"] is None for c in people) <= 8
    assert len({c["name"] for c in people}) == len(people)


def test_every_main_contact_of_a_won_deal_is_a_customer(seeded):
    status = {c["id"]: c["status"] for c in seeded["contacts"]}
    won = [d for d in seeded["deals"] if d["stage"] == "won" and d["contact_id"]]
    assert won
    assert all(status[d["contact_id"]] == "customer" for d in won)


def test_main_contacts_are_at_the_deals_organization(seeded):
    org_of = {c["id"]: c["organization_id"] for c in seeded["contacts"]}
    for d in seeded["deals"]:
        if d["contact_id"]:
            assert org_of[d["contact_id"]] == d["organization_id"]


def test_deals_values_and_stages(seeded):
    all_deals = seeded["deals"]
    assert 80 <= len(all_deals) <= 100
    assert all(5_000 <= d["value"] <= 150_000 for d in all_deals)
    stages = Counter(d["stage"] for d in all_deals)
    assert all(stages[s] >= 5 for s in OPEN_STAGES)
    assert 30 <= sum(stages[s] for s in OPEN_STAGES) <= 40
    assert 30 <= stages["won"] <= 40
    assert 17 <= stages["lost"] <= 23


def test_open_deals_late_and_closing_soon(seeded):
    open_deals = [d for d in seeded["deals"] if d["stage"] in OPEN_STAGES]
    late = [d for d in open_deals if d["close_date"] and d["close_date"] < TODAY]
    soon = [d for d in open_deals if d["close_date"] and TODAY <= d["close_date"] <= TODAY + timedelta(days=92)]
    assert 3 <= len(late) <= 8
    assert len(soon) >= 8


def test_a_win_in_each_of_the_last_12_months_with_a_gentle_rise(seeded):
    won = [d for d in seeded["deals"] if d["stage"] == "won"]
    per_month = [
        sum(months_back(TODAY, n) <= d["close_date"] < months_back(TODAY, n - 1) for d in won)
        for n in range(11, -1, -1)
    ]
    assert all(n >= 1 for n in per_month)
    first_half, second_half = sum(per_month[:6]), sum(per_month[6:11])
    assert second_half > first_half * 5 / 6 * 1.2  # the later months win more, even with one month fewer
    assert all(d["close_date"] <= TODAY for d in won)
    assert all(d["close_date"] >= months_back(TODAY, 11) for d in won)


def test_recent_wins_and_losses(seeded):
    window = TODAY - timedelta(days=29)
    recent = Counter(d["stage"] for d in seeded["deals"] if d["stage"] in ("won", "lost") and d["close_date"] >= window)
    assert recent["won"] >= 4
    assert recent["lost"] >= 3


@pytest.mark.parametrize(
    "day", [date(2026, 12, 1), date(2027, 3, 27), date(2027, 3, 30), date(2027, 1, 20), date(2028, 2, 29)]
)
def test_recent_wins_hold_on_any_day(day):
    data = seed.generate(day)
    window = day - timedelta(days=29)
    won = [d for d in data.deals if d["stage"] == "won"]
    assert sum(window <= d["close_date"] <= day for d in won) >= 4
    assert all(d["close_date"] <= day for d in won)
    assert sum(seed.month_start(day) <= d["close_date"] for d in won) >= 1


def test_activities_and_follow_ups(seeded):
    acts = seeded["activities"]
    assert 250 <= len(acts) <= 380
    kinds = Counter(a["kind"] for a in acts)
    types = Counter(a["type"] for a in acts if a["kind"] == "logged")
    assert set(kinds) == {"logged", "stage_change", "became_customer"}
    assert set(types) == {"note", "call", "email"}
    open_follow_ups = [a for a in acts if a["follow_up_date"] and not a["done"]]
    overdue = [a for a in open_follow_ups if a["follow_up_date"] < TODAY]
    upcoming = [a for a in open_follow_ups if TODAY <= a["follow_up_date"] <= TODAY + timedelta(days=7)]
    later = [a for a in open_follow_ups if a["follow_up_date"] > TODAY + timedelta(days=7)]
    done = [a for a in acts if a["done"]]
    assert 4 <= len(overdue) <= 8
    assert 6 <= len(upcoming) <= 10
    assert later and done
    assert all(a["follow_up_date"] for a in done)
    oldest = min(a["occurred_at"] for a in acts)
    assert oldest >= datetime.combine(TODAY - timedelta(days=520), datetime.min.time())


def test_every_activity_is_on_one_record(seeded):
    assert all((a["contact_id"] is None) != (a["deal_id"] is None) for a in seeded["activities"])


# ------------------------------------------------------------------ histories


def test_each_deals_stage_entries_match_its_history(seeded):
    names = {v: k for k, v in STAGE_NAMES.items()}
    by_deal: dict[int, list] = {}
    for a in sorted(seeded["activities"], key=lambda a: (a["occurred_at"], a["id"])):
        if a["kind"] == "stage_change":
            by_deal.setdefault(a["deal_id"], []).append(a)
    for d in seeded["deals"]:
        entries = by_deal.get(d["id"], [])
        path = []
        for e in entries:
            old, new = e["description"].removeprefix("Moved from ").split(" to ")
            if path:
                assert names[old] == path[-1]
            else:
                path.append(names[old])
            path.append(names[new])
            assert d["created_at"] <= e["occurred_at"]
        if not path:
            path = [d["stage"]]
        assert path[-1] == d["stage"]
        furthest = path[0]
        for stage in path[1:]:
            furthest = further(furthest, stage)
        assert d["furthest_stage"] == furthest
        if d["stage"] in ("won", "lost"):
            assert entries[-1]["occurred_at"].date() == d["close_date"]
        assert d["furthest_stage"] in PROGRESS


def test_became_customer_entries_match_the_wins(seeded):
    deals_by_id = {d["id"]: d for d in seeded["deals"]}
    entries = [a for a in seeded["activities"] if a["kind"] == "became_customer"]
    customers = {c["id"] for c in seeded["contacts"] if c["status"] == "customer"}
    assert entries
    assert {e["contact_id"] for e in entries} == customers
    assert len(entries) == len(customers)
    for e in entries:
        wins = [d for d in deals_by_id.values() if d["stage"] == "won" and d["contact_id"] == e["contact_id"]]
        first = min(wins, key=lambda d: d["close_date"])
        assert e["occurred_at"].date() == first["close_date"]
        assert e["description"] == f"Became a customer when {first['name']} was won"


def test_columns_start_ordered_by_close_date(seeded):
    for stage in OPEN_STAGES:
        column = sorted((d for d in seeded["deals"] if d["stage"] == stage), key=lambda d: d["position"])
        assert [d["position"] for d in column] == [float(n) for n in range(1, len(column) + 1)]
        dated = [d["close_date"] for d in column if d["close_date"]]
        assert dated == sorted(dated)


# ------------------------------------------------------------------ repeatable, large, reset


def test_seeding_twice_on_the_same_day_gives_the_same_data(engine):
    seed.load(engine)
    first = {t.name: rows(engine, t) for t in (organizations, contacts, deals, activities)}
    clock.freeze(NOW.replace(hour=17, minute=45))
    seed.load(engine)
    second = {t.name: rows(engine, t) for t in (organizations, contacts, deals, activities)}
    assert first == second


def test_another_day_gives_other_data():
    a, b = seed.generate(TODAY), seed.generate(TODAY + timedelta(days=1))
    assert [o["name"] for o in a.orgs] != [o["name"] for o in b.orgs]


def test_the_large_data_set_sizes():
    """Counted as generated, without writing them: writing takes over a second. 08-speed loads it for real."""
    large = seed.generate(TODAY, large=True)
    assert len(large.orgs) == 3000
    assert len(large.contacts) == 3000
    assert 2900 <= len(large.deals) <= 3100
    assert 5000 <= len(large.activities) <= 7000
    assert 950 <= sum(d["stage"] in OPEN_STAGES for d in large.deals) <= 1050
    assert len({o["name"] for o in large.orgs}) == 3000
    assert len({c["name"] for c in large.contacts}) == 3000


def test_nobody_added_or_changed_the_sample_data(seeded):
    """It shows \"Sample data\" where a person's name would be (SD8)."""
    for table in ("orgs", "contacts", "deals", "activities"):
        assert all(r["created_by"] is None and r["updated_by"] is None for r in seeded[table]), table


def test_a_reset_clears_the_people(engine):
    with transaction(engine) as c:
        c.execute(insert(people).values(id="local:robin@example.com", email="robin@example.com", updated_at=NOW))
    seed.load(engine)
    assert rows(engine, people) == []


def test_resetting_works_with_another_connection_open(engine, make_org):
    make_org("Real customer")
    with engine.connect() as other:
        # Another connection, like the running app's, holds a read open across the reset.
        other.execute(select(organizations.c.id)).all()
        loaded = seed.load(engine)
    names = {o["name"] for o in rows(engine, organizations)}
    assert "Real customer" not in names
    assert loaded["organizations"] == len(names)


# ------------------------------------------------------------------ the command and its prompt


def run(argv, answer: str = "", interactive=True):
    printed: list[str] = []
    asked: list[str] = []

    def ask(prompt: str) -> str:
        asked.append(prompt)
        return answer

    code = seed.main(argv, ask=ask, interactive=interactive, out=printed.append)
    return code, asked, printed


@pytest.fixture
def one_of_each(engine, make_org, make_contact, make_deal):
    org = make_org("Real customer")
    make_contact(organization_id=org)
    make_deal(organization_id=org)


@pytest.mark.parametrize("answer", ["no", "", "y", "YES please"])
def test_the_prompt_refuses_anything_but_yes(engine, one_of_each, answer):
    code, asked, printed = run([], answer)
    assert code == 1
    assert asked == [
        "This deletes 1 organization, 1 contact, 1 deal and 0 activities and loads the sample data. Type yes to continue: "
    ]
    assert printed == ["Nothing was changed."]
    assert [o["name"] for o in rows(engine, organizations)] == ["Real customer"]


def test_the_prompt_accepts_yes(engine, one_of_each):
    code, asked, printed = run([], "yes")
    assert code == 0 and len(asked) == 1
    assert printed[0].startswith("Loaded 30 organizations, ")
    assert "Real customer" not in {o["name"] for o in rows(engine, organizations)}


def test_yes_skips_the_prompt(engine, one_of_each):
    code, asked, _ = run(["--yes"], interactive=False)
    assert code == 0 and asked == []
    assert len(rows(engine, organizations)) == 30


def test_with_no_terminal_and_no_yes_it_stops(engine, one_of_each):
    code, asked, printed = run([], interactive=False)
    assert code == 1 and asked == []
    assert "npm run seed -- --yes" in printed[-1]
    assert [o["name"] for o in rows(engine, organizations)] == ["Real customer"]


def test_an_empty_database_loads_without_asking(engine):
    code, asked, _ = run([], interactive=False)
    assert code == 0 and asked == []


def test_it_resets_the_local_file_even_with_supabase_set(engine, monkeypatch):
    """npm run seed never touches Supabase (RN4)."""
    monkeypatch.setenv("DATABASE_URL", "postgresql://user:password@unreachable.invalid:5432/postgres")
    code, _, _ = run(["--yes"], interactive=False)
    assert code == 0
    assert len(rows(engine, organizations)) == 30


def test_it_brings_an_old_database_up_to_date_first(db_file):
    """A new file gets its tables from the migrations before the reset."""
    assert not db_file.exists()
    code, _, _ = run(["--yes"], interactive=False)
    assert code == 0 and db_file.exists()


def test_activities_count_in_the_prompt(engine, one_of_each):
    with transaction(engine) as c:
        deal_id = c.execute(select(deals.c.id)).scalar()
        c.execute(
            insert(activities).values(
                type="note",
                kind="logged",
                description="x",
                occurred_at=NOW,
                deal_id=deal_id,
                created_at=NOW,
                updated_at=NOW,
            )
        )
    _, asked, _ = run([], "no")
    assert "1 deal and 1 activity and loads" in asked[0]
