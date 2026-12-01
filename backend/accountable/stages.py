"""Stages, statuses, activity types and kinds."""

STAGES = ("new", "qualified", "proposal", "negotiation", "won", "lost")
OPEN_STAGES = ("new", "qualified", "proposal", "negotiation")
CLOSED_STAGES = ("won", "lost")

# Each stage's usual probability of close (ST1).
PROBABILITY = {"new": 10, "qualified": 25, "proposal": 50, "negotiation": 75, "won": 100, "lost": 0}

# The order the furthest stage moves along. Lost isn't a step in it (ST7).
PROGRESS = ("new", "qualified", "proposal", "negotiation", "won")

STAGE_NAMES = {s: s.capitalize() for s in STAGES}

STATUSES = ("lead", "qualified", "customer")
ACTIVITY_TYPES = ("note", "call", "email")
ACTIVITY_KINDS = ("logged", "stage_change", "became_customer")


def is_open(stage: str) -> bool:
    return stage in OPEN_STAGES


def further(a: str, b: str) -> str:
    """The further along of two stages in PROGRESS. Lost never moves it."""
    if b not in PROGRESS:
        return a
    return b if PROGRESS.index(b) > PROGRESS.index(a) else a
