"""The only place the backend reads the clock.

Times are the team's: the backend's own time zone, which `render.yaml` sets on Render, stored
without a time zone (concern 23). Tests fix the clock with `freeze()`.
"""

from datetime import date, datetime, timedelta

_frozen: datetime | None = None


def now() -> datetime:
    return _frozen if _frozen is not None else datetime.now().replace(microsecond=0)


def today() -> date:
    return now().date()


def utc_offset() -> int:
    """How many minutes the team's clock is ahead of UTC now, so a browser elsewhere can tell
    the team's time."""
    offset = now().astimezone().utcoffset()
    return int(offset.total_seconds() // 60) if offset is not None else 0


def team_time(moment: datetime) -> datetime:
    """A time as the team's clock reads it, without a time zone, to the second. A time that
    names its own zone, such as 11:00+01:00, is moved into the team's first."""
    if moment.tzinfo is not None:
        moment = moment.astimezone()
    return moment.replace(tzinfo=None, microsecond=0)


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
