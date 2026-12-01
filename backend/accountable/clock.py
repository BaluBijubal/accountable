"""The only place the backend reads the clock.

Times are local to the computer and stored without a time zone. Tests fix the clock with
`freeze()`. A deployed version would switch to the user's time zone here, in one place.
"""

from datetime import date, datetime, timedelta

_frozen: datetime | None = None


def now() -> datetime:
    return _frozen if _frozen is not None else datetime.now().replace(microsecond=0)


def today() -> date:
    return now().date()


def freeze(at: datetime | None) -> None:
    """Fix the clock at `at`, or let it run again with None. For tests."""
    global _frozen
    _frozen = at


def month_start(day: date, back: int = 0) -> date:
    """The first day of the month `back` months before `day`'s month (negative goes forward)."""
    index = day.year * 12 + day.month - 1 - back
    return date(index // 12, index % 12 + 1, 1)


def month_end(first: date) -> date:
    """The last day of the month that starts on `first`."""
    return month_start(first, -1) - timedelta(days=1)
