"""Where a dropped card lands, renumbering, and hidden won and lost deals."""

from datetime import date
from itertools import pairwise

import pytest
from accountable import rules
from accountable.db import transaction
from conftest import as_robin


def move(engine, deal_id, stage, after_id=None):
    with transaction(engine) as c:
        return rules.move_deal(c, deal_id, stage, after_id, by=as_robin(c))


@pytest.fixture
def column(make_deal, read):
    """Three proposal deals, a, b and c from the top, and one in negotiation."""

    def make():
        c = make_deal(name="c", stage="proposal")
        b = make_deal(name="b", stage="proposal")
        a = make_deal(name="a", stage="proposal")
        x = make_deal(name="x", stage="negotiation")
        assert read.column("proposal") == [a, b, c]
        return a, b, c, x

    return make


def test_a_drop_at_the_top(engine, column, read):
    a, b, c, x = column()
    move(engine, x, "proposal", None)
    assert read.column("proposal") == [x, a, b, c]


def test_a_drop_in_the_middle(engine, column, read):
    a, b, c, x = column()
    move(engine, x, "proposal", a)
    assert read.column("proposal") == [a, x, b, c]


def test_a_drop_at_the_bottom(engine, column, read):
    a, b, c, x = column()
    move(engine, x, "proposal", c)
    assert read.column("proposal") == [a, b, c, x]


def test_a_drop_into_an_empty_column(engine, column, read):
    a, *_ = column()
    move(engine, a, "won", None)
    assert read.column("won") == [a]
    assert read.deal(a)["position"] == 0


def test_a_drop_within_a_column_down_and_up(engine, column, read):
    a, b, c, _ = column()
    move(engine, a, "proposal", c)
    assert read.column("proposal") == [b, c, a]
    move(engine, a, "proposal", None)
    assert read.column("proposal") == [a, b, c]
    move(engine, c, "proposal", a)
    assert read.column("proposal") == [a, c, b]


def test_an_after_id_at_another_stage_is_refused(engine, column, read):
    a, b, c, x = column()
    with pytest.raises(rules.RuleError) as error:
        move(engine, a, "proposal", x)
    assert error.value.field == "after_id"
    with pytest.raises(rules.RuleError):
        move(engine, x, "proposal", 9999)
    with pytest.raises(rules.RuleError):
        move(engine, a, "proposal", a)
    assert read.column("proposal") == [a, b, c]


def test_sixty_drops_into_the_same_gap_renumber_and_keep_the_order(engine, make_deal, read):
    bottom = make_deal(name="bottom", stage="new")
    top = make_deal(name="top", stage="new")
    start = read.deal(top)["position"]
    dropped = []
    renumbered = False
    for i in range(60):
        deal = make_deal(name=f"d{i}", stage="qualified")
        move(engine, deal, "new", top)  # always straight below the top card
        dropped.append(deal)
        # A renumbering numbers the column 1, 2, 3, so the top card moves from -1 to 1.
        renumbered = renumbered or read.deal(top)["position"] != start
    assert renumbered
    # Each drop went straight below the top card, so the newest is second.
    assert read.column("new") == [top, *reversed(dropped), bottom]
    positions = [read.deal(d)["position"] for d in read.column("new")]
    assert all(b - a >= rules.MIN_GAP for a, b in pairwise(positions))


def test_a_stage_change_in_the_form_and_a_new_deal_go_to_the_top(engine, column, read, make_deal):
    a, b, c, x = column()
    with transaction(engine) as conn:
        rules.update_deal(conn, x, {"stage": "proposal"}, by=as_robin(conn))
    assert read.column("proposal") == [x, a, b, c]
    y = make_deal(name="y", stage="proposal")
    assert read.column("proposal")[0] == y


def test_hidden_won_deals_dont_upset_the_order_of_the_ones_on_the_board(engine, make_deal, read):
    # Seen on the board: recent wins A and B. Hidden: an old win H, whose position falls between them.
    b = make_deal(name="B", stage="won", close_date=date(2026, 11, 20))
    h = make_deal(name="H, won 40 days ago", stage="won", close_date=date(2026, 10, 22))
    a = make_deal(name="A", stage="won", close_date=date(2026, 11, 28))
    with transaction(engine) as conn:
        rules.move_deal(conn, h, "won", a, by=as_robin(conn))  # H now sits between A and B
    assert read.column("won") == [a, h, b]

    x = make_deal(name="X", stage="negotiation")
    move(engine, x, "won", a)  # dropped below A on the board, above B
    order = read.column("won")
    visible = [d for d in order if d != h]
    assert visible == [a, x, b]
