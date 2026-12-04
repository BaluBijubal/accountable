"""Stage changes (ST1 to ST7), expected revenue and late deals."""

from datetime import date, timedelta

import pytest
from accountable import rules
from accountable.db import transaction
from accountable.stages import PROBABILITY
from conftest import NOW, TODAY, as_robin


def move(engine, deal_id, stage, after_id=None):
    with transaction(engine) as c:
        return rules.move_deal(c, deal_id, stage, after_id, by=as_robin(c))


def edit(engine, deal_id, **values):
    with transaction(engine) as c:
        return rules.update_deal(c, deal_id, values, by=as_robin(c))


# ------------------------------------------------------------------ probability (ST1)


@pytest.mark.parametrize("stage", ["new", "qualified", "proposal", "negotiation", "won", "lost"])
def test_each_stage_sets_its_usual_probability(engine, make_deal, read, stage):
    start = "qualified" if stage == "new" else "new"
    deal = make_deal(stage=start)
    move(engine, deal, stage)
    assert read.deal(deal)["probability"] == PROBABILITY[stage]


def test_the_usual_probabilities():
    assert PROBABILITY == {"new": 10, "qualified": 25, "proposal": 50, "negotiation": 75, "won": 100, "lost": 0}


def test_a_probability_typed_by_hand_stays_until_the_next_stage_change(engine, make_deal, read):
    deal = make_deal(stage="proposal")
    edit(engine, deal, probability=60)
    edit(engine, deal, name="Renamed")
    assert read.deal(deal)["probability"] == 60
    move(engine, deal, "negotiation")
    assert read.deal(deal)["probability"] == 75


def test_a_request_that_sets_both_stage_and_probability_keeps_the_probability_given(engine, make_deal, read):
    deal = make_deal(stage="proposal")
    edit(engine, deal, stage="negotiation", probability=90)
    assert read.deal(deal)["probability"] == 90


def test_a_new_deal_takes_its_stage_probability_unless_one_is_given(make_deal, read):
    assert read.deal(make_deal(stage="proposal"))["probability"] == 50
    assert read.deal(make_deal(stage="proposal", probability=35))["probability"] == 35


# ------------------------------------------------------------------ close date (ST2, ST6)


@pytest.mark.parametrize("stage", ["won", "lost"])
def test_won_and_lost_set_the_close_date_to_today(engine, make_deal, read, stage):
    deal = make_deal(stage="negotiation", close_date=date(2027, 1, 15))
    changes = move(engine, deal, stage)
    assert read.deal(deal)["close_date"] == TODAY
    assert changes.close_date_set == TODAY


def test_a_close_date_given_with_the_stage_change_is_kept(engine, make_deal, read):
    deal = make_deal(stage="negotiation")
    edit(engine, deal, stage="won", close_date=date(2026, 11, 20))
    assert read.deal(deal)["close_date"] == date(2026, 11, 20)


def test_a_won_close_date_after_today_is_refused(engine, make_deal, read):
    deal = make_deal(stage="negotiation")
    with pytest.raises(rules.RuleError) as error:
        edit(engine, deal, stage="won", close_date=TODAY + timedelta(days=1))
    assert error.value.field == "close_date"
    assert read.deal(deal)["stage"] == "negotiation"


def test_editing_a_won_deals_close_date_to_after_today_is_refused(engine, make_deal):
    deal = make_deal(stage="won")
    with pytest.raises(rules.RuleError):
        edit(engine, deal, close_date=TODAY + timedelta(days=3))


def test_moving_out_of_won_or_lost_keeps_the_close_date(engine, make_deal, read):
    deal = make_deal(stage="won", close_date=date(2026, 11, 2))
    move(engine, deal, "negotiation")
    assert read.deal(deal)["close_date"] == date(2026, 11, 2)
    lost = make_deal(stage="lost", close_date=date(2026, 10, 9))
    edit(engine, lost, stage="proposal")
    assert read.deal(lost)["close_date"] == date(2026, 10, 9)


# ------------------------------------------------------------------ customers (ST3)


def test_a_win_makes_the_main_contact_a_customer_with_an_entry(engine, make_org, make_contact, make_deal, read):
    org = make_org()
    maya = make_contact(organization_id=org, status="qualified")
    deal = make_deal(name="Brightwater annual subscription", organization_id=org, contact_id=maya, stage="negotiation")
    changes = move(engine, deal, "won")
    assert read.contact(maya)["status"] == "customer"
    assert changes.became_customer == {"id": maya, "name": "Maya Chen"}
    entries = read.activities(contact_id=maya)
    assert [(e["kind"], e["description"], e["occurred_at"]) for e in entries] == [
        ("became_customer", "Became a customer when Brightwater annual subscription was won", NOW)
    ]


def test_no_entry_if_they_were_already_a_customer(engine, make_org, make_contact, make_deal, read):
    org = make_org()
    maya = make_contact(organization_id=org, status="customer")
    deal = make_deal(organization_id=org, contact_id=maya, stage="negotiation")
    changes = move(engine, deal, "won")
    assert changes.became_customer is None
    assert read.activities(contact_id=maya) == []


def test_a_win_with_no_main_contact_changes_no_contact(engine, make_org, make_contact, make_deal, read):
    org = make_org()
    maya = make_contact(organization_id=org)
    deal = make_deal(organization_id=org, stage="negotiation")
    changes = move(engine, deal, "won")
    assert changes.became_customer is None
    assert read.contact(maya)["status"] == "lead"


def test_moving_out_of_won_leaves_them_a_customer(engine, make_org, make_contact, make_deal, read):
    org = make_org()
    maya = make_contact(organization_id=org)
    deal = make_deal(organization_id=org, contact_id=maya, stage="negotiation")
    move(engine, deal, "won")
    move(engine, deal, "negotiation")
    assert read.contact(maya)["status"] == "customer"


def test_a_win_from_the_form_uses_the_name_saved_in_the_same_request(engine, make_org, make_contact, make_deal, read):
    org = make_org()
    maya = make_contact(organization_id=org)
    deal = make_deal(name="Old name", organization_id=org, contact_id=maya, stage="negotiation")
    edit(engine, deal, stage="won", name="New name")
    assert read.activities(contact_id=maya)[0]["description"] == "Became a customer when New name was won"


# ------------------------------------------------------------------ entries (ST4)


def test_each_stage_change_logs_an_entry_dated_now(engine, make_deal, read):
    deal = make_deal(stage="proposal")
    move(engine, deal, "negotiation")
    edit(engine, deal, stage="won")
    entries = read.activities(deal_id=deal)
    assert [(e["kind"], e["type"], e["description"], e["occurred_at"]) for e in entries] == [
        ("stage_change", "note", "Moved from Proposal to Negotiation", NOW),
        ("stage_change", "note", "Moved from Negotiation to Won", NOW),
    ]


def test_a_move_within_a_column_logs_nothing_and_keeps_the_probability(engine, make_deal, read):
    first = make_deal(stage="proposal")
    second = make_deal(stage="proposal", probability=65)
    changes = move(engine, second, "proposal", after_id=first)
    assert not changes.stage_changed
    assert read.activities(deal_id=second) == []
    assert read.deal(second)["probability"] == 65


def test_creating_or_editing_adds_no_entry(engine, make_deal, read):
    deal = make_deal(stage="proposal")
    edit(engine, deal, name="Renamed", value=5000)
    assert read.activities() == []


# ------------------------------------------------------------------ deals added closed (ST5)


def test_a_deal_added_into_won_gets_today_a_customer_and_no_stage_entry(
    engine, make_org, make_contact, make_deal, read
):
    org = make_org()
    maya = make_contact(organization_id=org)
    deal = make_deal(organization_id=org, contact_id=maya, stage="won")
    row = read.deal(deal)
    assert row["close_date"] == TODAY
    assert row["probability"] == 100
    assert row["furthest_stage"] == "won"
    assert read.contact(maya)["status"] == "customer"
    assert read.activities(deal_id=deal) == []
    assert [e["kind"] for e in read.activities(contact_id=maya)] == ["became_customer"]


def test_a_deal_added_into_lost_gets_today(make_deal, read):
    row = read.deal(make_deal(stage="lost"))
    assert row["close_date"] == TODAY
    assert row["probability"] == 0
    assert row["furthest_stage"] == "new"
    assert read.activities() == []


def test_a_deal_added_into_won_keeps_a_past_close_date_given(make_deal, read):
    assert read.deal(make_deal(stage="won", close_date=date(2026, 11, 3)))["close_date"] == date(2026, 11, 3)


# ------------------------------------------------------------------ furthest stage (ST7)


def test_the_furthest_stage_moves_forward_never_back(engine, make_deal, read):
    deal = make_deal(stage="new")
    assert read.deal(deal)["furthest_stage"] == "new"
    move(engine, deal, "proposal")
    assert read.deal(deal)["furthest_stage"] == "proposal"
    move(engine, deal, "qualified")
    assert read.deal(deal)["furthest_stage"] == "proposal"
    move(engine, deal, "won")
    assert read.deal(deal)["furthest_stage"] == "won"
    move(engine, deal, "new")
    assert read.deal(deal)["furthest_stage"] == "won"


def test_lost_doesnt_count_so_new_to_lost_keeps_new(engine, make_deal, read):
    deal = make_deal(stage="new")
    move(engine, deal, "lost")
    assert read.deal(deal)["furthest_stage"] == "new"


def test_a_deal_added_at_a_later_stage_starts_there(make_deal, read):
    assert read.deal(make_deal(stage="negotiation"))["furthest_stage"] == "negotiation"


# ------------------------------------------------------------------ expected revenue and late


def test_expected_revenue_rounds_halves_up():
    assert rules.expected_revenue(12_345, 25) == 3_086
    assert rules.expected_revenue(2, 25) == 1
    assert rules.expected_revenue(1, 50) == 1
    assert rules.expected_revenue(1, 49) == 0
    assert rules.expected_revenue(0, 75) == 0
    assert rules.expected_revenue(1_000_000_000, 100) == 1_000_000_000


def test_totals_add_each_deals_own_rounding():
    deals = [(2, 25), (2, 25), (2, 25)]
    assert sum(rules.expected_revenue(v, p) for v, p in deals) == 3
    assert rules.expected_revenue(6, 25) == 2


def test_late_deals():
    yesterday, tomorrow = TODAY - timedelta(days=1), TODAY + timedelta(days=1)
    assert rules.is_late("proposal", yesterday, TODAY)
    assert not rules.is_late("proposal", TODAY, TODAY)
    assert not rules.is_late("proposal", tomorrow, TODAY)
    assert not rules.is_late("proposal", None, TODAY)
    assert not rules.is_late("won", yesterday, TODAY)
    assert not rules.is_late("lost", yesterday, TODAY)
