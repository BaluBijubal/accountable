"""The sample data (SD1 to SD8), and `python -m accountable.seed`, which resets the local database to it.

A fixed skeleton keeps the promises: how many deals are won each month, how many are won and
lost in the last 30 days, how many open deals are late, and how many follow-ups are overdue
and upcoming. Randomness only picks names, values and days within it. The random generator
is seeded with today's date, and every date is relative to today, so seeding twice on the
same day gives the same data (SD6). Nobody added the sample data, so its `created_by` and
`updated_by` stay empty (SD8).

`npm run seed` only ever resets the local file, never Supabase (RN4). The built app's first
start loads the sample data into Supabase through `load` (RN10).
"""

import argparse
import random
import re
import sys
from collections.abc import Callable
from dataclasses import dataclass
from datetime import date, datetime, time, timedelta
from typing import Any

from sqlalchemy import Connection, Engine, delete, func, insert, select

from . import clock, config, migrations
from .clock import month_end, month_start
from .db import (
    activities,
    contacts,
    deals,
    make_engine,
    organizations,
    people,
    reset_id_sequences,
    transaction,
)
from .sample_names import (
    AREA_CODES,
    CALLS,
    EMAILS,
    FIRST_NAMES,
    FOLLOW_UPS,
    INDUSTRIES,
    JOB_TITLES,
    LAST_NAMES,
    NOTES,
    ORG_NOTES,
    ORG_WORDS,
    PROJECT_DEALS,
    SUBSCRIPTION_DEALS,
)
from .stages import OPEN_STAGES, PROBABILITY, PROGRESS, STAGE_NAMES, further


@dataclass(frozen=True)
class Size:
    orgs: int
    contacts: int
    contacts_without_org: int
    open_deals: int
    late: int
    undated: int
    # Wins in each of the 11 months before this one, oldest first: a gentle rise.
    wins_by_month: tuple[int, ...]
    # Multiplies this month's wins and the wins needed in the last 30 days.
    scale: int
    lost: int
    lost_recent: int
    activities: int
    overdue: int
    upcoming: int
    later: int
    done: int
    # How far along new deals start: weights for New, Qualified and Proposal.
    start_weights: tuple[float, float, float]
    skip_chance: float


NORMAL = Size(
    orgs=30,
    contacts=90,
    contacts_without_org=4,
    open_deals=35,
    late=5,
    undated=2,
    wins_by_month=(2, 2, 2, 3, 2, 3, 3, 3, 4, 4, 4),
    scale=1,
    lost=20,
    lost_recent=3,
    activities=300,
    overdue=6,
    upcoming=8,
    later=6,
    done=10,
    start_weights=(0.5, 0.3, 0.2),
    skip_chance=0.25,
)

LARGE = Size(
    orgs=3000,
    contacts=3000,
    contacts_without_org=100,
    open_deals=1000,
    late=80,
    undated=40,
    wins_by_month=tuple(40 * n for n in NORMAL.wins_by_month),
    scale=40,
    lost=700,
    lost_recent=60,
    activities=6000,
    overdue=60,
    upcoming=80,
    later=60,
    done=100,
    start_weights=(0.1, 0.3, 0.6),
    skip_chance=0.5,
)

RECENT_WINS = 4  # at least this many wins in the last 30 days (SD4)


def slug(text: str) -> str:
    return re.sub(r"[^a-z0-9]", "", text.lower())


class Generator:
    def __init__(self, today: date, size: Size):
        self.today = today
        self.size = size
        self.rng = random.Random(today.isoformat())
        self.orgs: list[dict[str, Any]] = []
        self.contacts: list[dict[str, Any]] = []
        self.deals: list[dict[str, Any]] = []
        self.activities: list[dict[str, Any]] = []
        self.org_contacts: dict[int, list[int]] = {}

    # ------------------------------------------------------------ helpers

    def day_between(self, first: date, last: date) -> date:
        if last <= first:
            return first
        return first + timedelta(days=self.rng.randint(0, (last - first).days))

    def at(self, day: date) -> datetime:
        """A time of day for something that happened on `day`.

        Today's events are early in the morning, at times that don't depend on when the seed
        runs, so seeding twice on the same day gives the same data.
        """
        if day >= self.today:
            minutes = self.rng.randint(7 * 60 + 30, 9 * 60 + 30)
        else:
            minutes = self.rng.randint(8 * 60, 18 * 60)
        return datetime.combine(day, time()) + timedelta(minutes=minutes)

    def money(self, low: int, high: int) -> int:
        # Lower values are more common; everything is a round $500.
        value = self.rng.triangular(low, high, low + (high - low) * 0.25)
        return int(round(value / 500) * 500)

    def log(
        self,
        *,
        kind: str,
        type_: str,
        description: str,
        at: datetime,
        deal_id=None,
        contact_id=None,
        follow_up: date | None = None,
        done: bool = False,
    ) -> None:
        self.activities.append(
            {
                "id": len(self.activities) + 1,
                "type": type_,
                "kind": kind,
                "description": description,
                "occurred_at": at,
                "follow_up_date": follow_up,
                "done": done,
                "contact_id": contact_id,
                "deal_id": deal_id,
                "created_at": at,
                "updated_at": at,
            }
        )

    # ------------------------------------------------------------ organizations and contacts

    def make_organizations(self) -> None:
        words = ORG_WORDS[:]
        self.rng.shuffle(words)
        industries = list(INDUSTRIES)
        seen: set[str] = set()
        for i in range(self.size.orgs):
            word = words[i % len(words)]
            # Each round through the words shifts the industries, so names stay unique.
            industry = industries[(i + i // len(words)) % len(industries)]
            nouns = INDUSTRIES[industry]
            start = self.rng.randrange(len(nouns))
            for step in range(len(nouns)):
                name = f"{word} {nouns[(start + step) % len(nouns)]}"
                if name not in seen:
                    break
            seen.add(name)
            created = self.at(self.today - timedelta(days=self.rng.randint(540, 900)))
            domain = slug(name) + ".com"
            self.orgs.append(
                {
                    "id": i + 1,
                    "name": name,
                    "website": None if i % 11 == 7 else f"https://www.{domain}",
                    "industry": industry,
                    "notes": self.rng.choice(ORG_NOTES) if i % 3 != 2 else None,
                    "created_at": created,
                    "updated_at": created,
                    "_word": word,
                    "_domain": domain,
                }
            )

    def make_contacts(self) -> None:
        pairs = [(first, last) for first in FIRST_NAMES for last in LAST_NAMES]
        self.rng.shuffle(pairs)
        with_org = self.size.contacts - self.size.contacts_without_org
        for i in range(self.size.contacts):
            first, last = pairs[i]
            if i < with_org:
                # Every organization gets one contact before any gets a second.
                org = self.orgs[i] if i < len(self.orgs) else self.rng.choice(self.orgs)
                domain = org["_domain"]
                created = org["created_at"] + timedelta(days=self.rng.randint(0, 60))
            else:
                org = None
                domain = f"{slug(last)}consulting.com"
                created = self.at(self.today - timedelta(days=self.rng.randint(200, 500)))
            contact = {
                "id": i + 1,
                "name": f"{first} {last}",
                "email": f"{first.lower()}.{last.lower()}@{domain}",
                "phone": f"({self.rng.choice(AREA_CODES)}) 555-01{self.rng.randint(0, 99):02d}",
                "job_title": None if i % 10 == 9 else self.rng.choice(JOB_TITLES),
                "organization_id": org["id"] if org else None,
                "status": "lead",
                "created_at": created,
                "updated_at": created,
            }
            self.contacts.append(contact)
            if org:
                self.org_contacts.setdefault(org["id"], []).append(contact["id"])

    # ------------------------------------------------------------ deals and their histories

    def win_dates(self) -> list[date]:
        """Wins over the last 12 months: a fixed number each month, with enough in the last 30 days."""
        today, size = self.today, self.size
        dates: list[date] = []
        for back, count in zip(range(11, 0, -1), size.wins_by_month):
            first = month_start(today, back)
            last = month_end(first)
            if back == 1:
                # Enough of last month's wins fall in the last 30 days.
                this_month = max(1, round(today.day / 8)) * size.scale
                recent = max(0, RECENT_WINS * size.scale - this_month)
                window_start = max(first, today - timedelta(days=29))
                recent = min(recent, count)
                dates += [self.day_between(window_start, last) for _ in range(recent)]
                dates += [self.day_between(first, last) for _ in range(count - recent)]
            else:
                dates += [self.day_between(first, last) for _ in range(count)]
        this_month = max(1, round(today.day / 8)) * size.scale
        dates += [self.day_between(month_start(today), today) for _ in range(this_month)]
        return dates

    def lost_dates(self) -> list[date]:
        today, size = self.today, self.size
        recent = [self.day_between(today - timedelta(days=29), today) for _ in range(size.lost_recent)]
        older = [
            self.day_between(today - timedelta(days=364), today - timedelta(days=30))
            for _ in range(size.lost - size.lost_recent)
        ]
        return recent + older

    def open_plan(self) -> list[tuple[str, date | None]]:
        """Each open deal's stage and close date: a few late, a few undated, most in the months ahead."""
        today, size = self.today, self.size
        plan: list[tuple[str, date | None]] = []
        for i in range(size.open_deals):
            stage = OPEN_STAGES[i % 4]
            if i < size.late:
                close = self.day_between(today - timedelta(days=25), today - timedelta(days=1))
            elif i < size.late + size.undated:
                close = None
            elif self.rng.random() < 0.6:
                close = self.day_between(today + timedelta(days=1), today + timedelta(days=90))
            else:
                close = self.day_between(today + timedelta(days=91), today + timedelta(days=200))
            plan.append((stage, close))
        return plan

    def start_stage(self, cap: str) -> str:
        options = [s for s in ("new", "qualified", "proposal") if PROGRESS.index(s) <= PROGRESS.index(cap)]
        weights = self.size.start_weights[: len(options)]
        return self.rng.choices(options, weights=weights)[0]

    def path(self, start: str, last_open: str) -> list[str]:
        """The open stages a deal passes through, sometimes skipping one in the middle."""
        stages = list(PROGRESS[PROGRESS.index(start) : PROGRESS.index(last_open) + 1])
        if len(stages) > 2 and self.rng.random() < self.size.skip_chance:
            stages.pop(self.rng.randrange(1, len(stages) - 1))
        return stages

    def deal_name(self, org: dict[str, Any], used: set[str]) -> tuple[str, int]:
        for _ in range(6):
            project = self.rng.random() < 0.4
            pattern = self.rng.choice(PROJECT_DEALS if project else SUBSCRIPTION_DEALS)
            seats = self.rng.choice([10, 15, 20, 25, 40, 60, 80, 120])
            name = pattern.format(org=org["_word"], seats=seats)
            if name not in used:
                break
        used.add(name)
        value = self.money(20_000, 150_000) if project else self.money(5_000, 60_000)
        return name, value

    def make_deals(self) -> None:
        today = self.today
        yesterday = today - timedelta(days=1)
        # (final stage, the day it closed or will close, the last day of its history:
        # the day it closed, or yesterday for an open deal)
        specs: list[tuple[str, date | None, date]] = [("won", d, d) for d in self.win_dates()]
        specs += [("lost", d, d) for d in self.lost_dates()]
        specs += [(stage, close, yesterday) for stage, close in self.open_plan()]
        self.rng.shuffle(specs)

        used_names: set[str] = set()
        for i, (stage, close, end) in enumerate(specs):
            deal_id = i + 1
            org = self.rng.choice(self.orgs)
            people = self.org_contacts.get(org["id"], [])
            contact_id = self.rng.choice(people) if people and self.rng.random() < 0.92 else None
            name, value = self.deal_name(org, used_names)

            # The history: when it was created and each stage it passed through, with dates.
            if stage == "won":
                stages = self.path(self.start_stage("proposal"), "negotiation") + ["won"]
                created_day = end - timedelta(days=self.rng.randint(20, 140))
            elif stage == "lost":
                start = self.start_stage("qualified")
                last_open = self.rng.choice(PROGRESS[PROGRESS.index(start) : 4])
                stages = self.path(start, last_open) + ["lost"]
                created_day = end - timedelta(days=self.rng.randint(15, 120))
            else:
                stages = self.path(self.start_stage(stage), stage)
                created_day = today - timedelta(days=self.rng.randint(8, 160))

            moves = len(stages) - 1
            if stage in ("won", "lost"):
                middle_days = sorted(
                    self.day_between(created_day + timedelta(days=1), end - timedelta(days=1)) for _ in range(moves - 1)
                )
                move_days = middle_days + [end]
            else:
                move_days = sorted(self.day_between(created_day + timedelta(days=1), end) for _ in range(moves))
            created_at = self.at(created_day)
            moments = sorted(self.at(d) for d in move_days)
            moments = [max(m, created_at + timedelta(minutes=5 * (n + 1))) for n, m in enumerate(moments)]

            furthest = stages[0]
            for old, new, moment in zip(stages, stages[1:], moments):
                furthest = further(furthest, new)
                self.log(
                    kind="stage_change",
                    type_="note",
                    description=f"Moved from {STAGE_NAMES[old]} to {STAGE_NAMES[new]}",
                    at=moment,
                    deal_id=deal_id,
                )

            probability = PROBABILITY[stage]
            if stage in OPEN_STAGES and self.rng.random() < 0.1:
                probability = min(95, max(5, probability + self.rng.choice([-10, -5, 5, 10, 15])))

            self.deals.append(
                {
                    "id": deal_id,
                    "name": name,
                    "organization_id": org["id"],
                    "contact_id": contact_id,
                    "stage": stage,
                    "value": value,
                    "probability": probability,
                    "close_date": close,
                    "position": 0.0,
                    "furthest_stage": furthest,
                    "created_at": created_at,
                    "updated_at": moments[-1] if moments else created_at,
                    "_won_at": moments[-1] if stage == "won" else None,
                }
            )

    def make_customers(self) -> None:
        """Each won deal's main contact became a customer the first time one of their deals was won."""
        contacts_by_id = {c["id"]: c for c in self.contacts}
        won = sorted((d for d in self.deals if d["stage"] == "won"), key=lambda d: (d["_won_at"], d["id"]))
        for deal in won:
            contact = contacts_by_id.get(deal["contact_id"]) if deal["contact_id"] else None
            if contact is None or contact["status"] == "customer":
                continue
            contact["status"] = "customer"
            contact["updated_at"] = deal["_won_at"]
            self.log(
                kind="became_customer",
                type_="note",
                description=f"Became a customer when {deal['name']} was won",
                at=deal["_won_at"],
                contact_id=contact["id"],
            )
        for contact in self.contacts:
            if contact["status"] != "customer" and self.rng.random() < 0.35:
                contact["status"] = "qualified"

    def set_positions(self) -> None:
        """Each column starts ordered by close date: soonest first, and newest first for Won and Lost."""
        for stage in ("new", "qualified", "proposal", "negotiation", "won", "lost"):
            column = [d for d in self.deals if d["stage"] == stage]
            if stage in OPEN_STAGES:
                column.sort(key=lambda d: (d["close_date"] or date.max, d["id"]))
            else:
                column.sort(key=lambda d: (d["close_date"], d["id"]), reverse=True)
            for number, deal in enumerate(column, start=1):
                deal["position"] = float(number)

    # ------------------------------------------------------------ activities

    def make_follow_ups(self) -> None:
        today, size = self.today, self.size
        open_deals = [d for d in self.deals if d["stage"] in OPEN_STAGES]
        people = [c for c in self.contacts if c["organization_id"] is not None]
        groups = [
            (size.overdue, lambda: self.day_between(today - timedelta(days=12), today - timedelta(days=1)), False),
            (size.upcoming, lambda: self.day_between(today, today + timedelta(days=7)), False),
            (size.later, lambda: self.day_between(today + timedelta(days=9), today + timedelta(days=40)), False),
            (size.done, lambda: self.day_between(today - timedelta(days=60), today - timedelta(days=1)), True),
        ]
        n = 0
        for count, pick_day, done in groups:
            for _ in range(count):
                due = pick_day()
                happened = min(due - timedelta(days=self.rng.randint(2, 10)), today - timedelta(days=1))
                text = FOLLOW_UPS[n % len(FOLLOW_UPS)]
                n += 1
                if self.rng.random() < 0.67 and open_deals:
                    target = {"deal_id": self.rng.choice(open_deals)["id"]}
                else:
                    target = {"contact_id": self.rng.choice(people)["id"]}
                self.log(
                    kind="logged",
                    type_=self.rng.choice(["call", "email", "note"]),
                    description=text,
                    at=self.at(happened),
                    follow_up=due,
                    done=done,
                    **target,
                )

    def make_logged(self) -> None:
        today = self.today
        count = max(self.size.activities - len(self.activities), self.size.activities // 12)
        people = [c for c in self.contacts]
        for _ in range(count):
            type_ = self.rng.choices(["call", "email", "note"], weights=[35, 35, 30])[0]
            text = self.rng.choice({"call": CALLS, "email": EMAILS, "note": NOTES}[type_])
            text = text.format(seats=self.rng.choice([20, 40, 60, 80]))
            if self.rng.random() < 0.7:
                deal = self.rng.choice(self.deals)
                first = deal["created_at"].date()
                last = deal["close_date"] if deal["stage"] in ("won", "lost") else today - timedelta(days=1)
                day = self.day_between(first, min(last, today - timedelta(days=1)))
                self.log(kind="logged", type_=type_, description=text, at=self.at(day), deal_id=deal["id"])
            else:
                contact = self.rng.choice(people)
                day = self.day_between(today - timedelta(days=330), today - timedelta(days=1))
                self.log(kind="logged", type_=type_, description=text, at=self.at(day), contact_id=contact["id"])

    def build(self) -> "Generator":
        self.make_organizations()
        self.make_contacts()
        self.make_deals()
        self.make_customers()
        self.set_positions()
        self.make_follow_ups()
        self.make_logged()
        return self


def clean(rows: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Drop the generator's own working keys, which start with an underscore."""
    return [{k: v for k, v in row.items() if not k.startswith("_")} for row in rows]


def generate(today: date, large: bool = False) -> Generator:
    return Generator(today, LARGE if large else NORMAL).build()


# ---------------------------------------------------------------- loading and resetting


def counts(conn: Connection) -> dict[str, int]:
    return {
        name: conn.execute(select(func.count()).select_from(table)).scalar_one()
        for name, table in (
            ("organizations", organizations),
            ("contacts", contacts),
            ("deals", deals),
            ("activities", activities),
        )
    }


def _insert(conn: Connection, table, rows: list[dict[str, Any]], chunk: int = 2000) -> None:
    for start in range(0, len(rows), chunk):
        conn.execute(insert(table), rows[start : start + chunk])


def fill(conn: Connection, large: bool = False) -> dict[str, int]:
    """Add the sample data to empty tables, in the caller's transaction.

    The rows carry their own ids, so on Postgres the id sequences then move past them, or the
    next record anyone adds would collide with the first sample one.
    """
    data = generate(clock.today(), large=large)
    _insert(conn, organizations, clean(data.orgs))
    _insert(conn, contacts, clean(data.contacts))
    _insert(conn, deals, clean(data.deals))
    _insert(conn, activities, clean(data.activities))
    reset_id_sequences(conn)
    return counts(conn)


def load(engine: Engine, large: bool = False) -> dict[str, int]:
    """Replace every row with the sample data, people included, in one transaction.

    It deletes rows rather than the file, because Windows won't delete a file the running app
    has open, and so the running app sees the reset at its next request.
    """
    with transaction(engine, write=True) as conn:
        for table in (activities, deals, contacts, organizations, people):
            conn.execute(delete(table))
        return fill(conn, large=large)


def plural(n: int, one: str, many: str) -> str:
    return f"{n:,} {one if n == 1 else many}"


def describe(c: dict[str, int]) -> str:
    return (
        f"{plural(c['organizations'], 'organization', 'organizations')}, "
        f"{plural(c['contacts'], 'contact', 'contacts')}, "
        f"{plural(c['deals'], 'deal', 'deals')} and "
        f"{plural(c['activities'], 'activity', 'activities')}"
    )


def main(
    argv: list[str] | None = None,
    *,
    ask: Callable[[str], str] = input,
    interactive: bool | None = None,
    out: Callable[[str], None] = print,
) -> int:
    parser = argparse.ArgumentParser(
        prog="npm run seed --",
        description="Reset Accountable's local data to the sample data. It never touches Supabase.",
    )
    parser.add_argument("--yes", action="store_true", help="don't ask first")
    parser.add_argument("--large", action="store_true", help="load a few thousand of each record, for speed checks")
    args = parser.parse_args(argv)

    engine = make_engine(config.local_db_path())
    try:
        migrations.upgrade(engine)
        with transaction(engine, write=False) as conn:
            before = counts(conn)

        if any(before.values()) and not args.yes:
            if interactive is None:
                interactive = sys.stdin.isatty()
            if not interactive:
                out("There's no terminal to ask in, so nothing was changed.")
                out("To reset the data without being asked, run: npm run seed -- --yes")
                return 1
            answer = ask(f"This deletes {describe(before)} and loads the sample data. Type yes to continue: ")
            if answer.strip().lower() != "yes":
                out("Nothing was changed.")
                return 1

        loaded = load(engine, large=args.large)
        out(f"Loaded {describe(loaded)}{' (the large data set)' if args.large else ''}.")
        return 0
    finally:
        engine.dispose()


if __name__ == "__main__":
    sys.exit(main())
