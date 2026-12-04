"""Pydantic models for each record (create, update, read), the table pages, and the messages
for failed checks. The frontend's types are generated from these, so they have clear names.

Update models leave every field optional: only the fields a request sends are changed.
Required fields can't be set to null on an update: one that's left out is `MISSING`, not None.
"""

import re
from datetime import date, datetime
from typing import Annotated, Any, Literal

from pydantic import MISSING, BaseModel, BeforeValidator, ConfigDict, Field, StringConstraints

from .db import NAME_MAX, TEXT_MAX, VALUE_MAX

StageName = Literal["new", "qualified", "proposal", "negotiation", "won", "lost"]
StatusName = Literal["lead", "qualified", "customer"]
ActivityType = Literal["note", "call", "email"]
ActivityKind = Literal["logged", "stage_change", "became_customer"]

# The same simple check as the frontend's: something, an @, something, a dot, something.
EMAIL_PATTERN = r"^[^\s@]+@[^\s@]+\.[^\s@]+$"


def _strip(value: Any) -> Any:
    return value.strip() if isinstance(value, str) else value


def _blank_to_none(value: Any) -> Any:
    value = _strip(value)
    return None if value == "" else value


Name = Annotated[str, BeforeValidator(_strip), StringConstraints(min_length=1, max_length=NAME_MAX)]
Short = Annotated[Annotated[str, StringConstraints(max_length=NAME_MAX)] | None, BeforeValidator(_blank_to_none)]
LongText = Annotated[Annotated[str, StringConstraints(max_length=TEXT_MAX)] | None, BeforeValidator(_blank_to_none)]
Description = Annotated[str, BeforeValidator(_strip), StringConstraints(min_length=1, max_length=TEXT_MAX)]
Email = Annotated[
    Annotated[str, StringConstraints(max_length=NAME_MAX, pattern=EMAIL_PATTERN)] | None,
    BeforeValidator(_blank_to_none),
]
Value = Annotated[int, Field(ge=0, le=VALUE_MAX)]
Probability = Annotated[int, Field(ge=0, le=100)]


class Strict(BaseModel):
    model_config = ConfigDict(extra="ignore")


# ------------------------------------------------------------------ messages

# The same plain-English messages as the frontend's Zod schemas (frontend/src/lib/schemas.ts).
REQUIRED = {
    "name": "Enter a name",
    "organization_id": "Choose an organization",
    "value": "Enter a value",
    "description": "Enter a description",
    "stage": "Choose a stage",
    "status": "Choose a status",
    "type": "Choose a type",
    "occurred_at": "Enter a date and time",
}
INVALID = {
    "email": "Enter an email address like name@example.com",
    "value": "Enter a whole number of dollars, from $0 to $1,000,000,000",
    "probability": "Enter a whole number from 0 to 100",
    "close_date": "Enter a date",
    "follow_up_date": "Enter a date",
    "occurred_at": "Enter a date and time",
    "stage": "Choose a stage",
    "status": "Choose a status",
    "type": "Choose a type",
    "organization_id": "Choose an organization",
    "contact_id": "Choose a contact",
    "deal_id": "Choose a deal",
    "after_id": "Drop the card below a deal in the same column",
    "done": "Tick Done or leave it",
}
TOO_LONG = {
    "notes": "Use 10,000 characters or fewer",
    "description": "Use 10,000 characters or fewer",
}
TOO_LONG_DEFAULT = "Use 200 characters or fewer"


def message_for(field: str, error_type: str, given: Any = None) -> str:
    """The message for one failed check: missing or empty gets the field's required message."""
    if error_type in ("string_too_long", "too_long"):
        return TOO_LONG.get(field, TOO_LONG_DEFAULT)
    empty = error_type in ("missing", "string_too_short", "too_short") or given is None
    if empty and field in REQUIRED:
        return REQUIRED[field]
    return INVALID.get(field) or REQUIRED.get(field) or "Check this field"


class FieldError(BaseModel):
    field: str
    message: str


class ValidationErrors(BaseModel):
    detail: list[FieldError]


class Missing(BaseModel):
    detail: str


# ------------------------------------------------------------------ shared pieces


class Ref(BaseModel):
    """A linked record: its id and name."""

    id: int
    name: str


class RecordRef(BaseModel):
    """The record an activity was logged on."""

    kind: Literal["contact", "deal"]
    id: int
    name: str


class Option(BaseModel):
    id: int
    name: str


class StageCounts(BaseModel):
    stage: StageName
    count: int
    value: int


class WhoChanged(BaseModel):
    """Who added a record and who last changed it: a person's name, or null for the sample data (PE3)."""

    added_by: str | None
    changed_by: str | None


# ------------------------------------------------------------------ signing in


class AppConfig(BaseModel):
    """What the built app's sign-in needs, null in local mode, and the team's clock."""

    supabase_url: str | None
    supabase_publishable_key: str | None
    utc_offset: int = Field(
        description="Minutes the team's clock is ahead of UTC, so a form can start at the team's now (concern 23)"
    )


class Me(BaseModel):
    """The signed-in person. `name` is the display name, or the email without one (PE1)."""

    name: str
    email: str


# ------------------------------------------------------------------ organizations


class OrganizationCreate(Strict):
    name: Name
    website: Short = None
    industry: Short = None
    notes: LongText = None


class OrganizationUpdate(Strict):
    name: Name | MISSING = MISSING
    website: Short = None
    industry: Short = None
    notes: LongText = None


class Organization(BaseModel):
    id: int
    name: str
    website: str | None
    industry: str | None
    notes: str | None
    created_at: datetime
    updated_at: datetime


class OrganizationRow(BaseModel):
    id: int
    name: str
    industry: str | None
    website: str | None
    contact_count: int
    open_count: int
    open_value: int


class OrganizationPage(BaseModel):
    items: list[OrganizationRow]
    total: int
    page: int
    page_size: int


class ContactSummary(BaseModel):
    id: int
    name: str
    job_title: str | None
    status: StatusName


class DealSummary(BaseModel):
    id: int
    name: str
    stage: StageName
    value: int
    probability: int
    close_date: date | None
    is_late: bool


class OrganizationDetail(Organization, WhoChanged):
    open_count: int
    open_value: int
    won_value: int
    contacts: list[ContactSummary]
    deals: list[DealSummary]


class OrganizationImpact(BaseModel):
    contacts: int
    deals: int


# ------------------------------------------------------------------ contacts


class ContactCreate(Strict):
    name: Name
    email: Email = None
    phone: Short = None
    job_title: Short = None
    organization_id: int | None = None
    status: StatusName = "lead"


class ContactUpdate(Strict):
    name: Name | MISSING = MISSING
    email: Email = None
    phone: Short = None
    job_title: Short = None
    organization_id: int | None = None
    status: StatusName | MISSING = MISSING


class Contact(BaseModel):
    id: int
    name: str
    email: str | None
    phone: str | None
    job_title: str | None
    organization_id: int | None
    organization: Ref | None
    status: StatusName
    created_at: datetime
    updated_at: datetime


class StatusCounts(BaseModel):
    all: int
    lead: int
    qualified: int
    customer: int


class ContactPage(BaseModel):
    items: list[Contact]
    total: int
    page: int
    page_size: int
    status_counts: StatusCounts


class ContactDetail(Contact, WhoChanged):
    deals: list[DealSummary]


class ContactImpact(BaseModel):
    deals: int
    activities: int


# ------------------------------------------------------------------ deals


class DealCreate(Strict):
    name: Name
    organization_id: int
    contact_id: int | None = None
    stage: StageName = "new"
    value: Value
    probability: Probability | None = None
    close_date: date | None = None


class DealUpdate(Strict):
    name: Name | MISSING = MISSING
    organization_id: int | None = None
    contact_id: int | None = None
    stage: StageName | MISSING = MISSING
    value: Value | MISSING = MISSING
    probability: Probability | MISSING = MISSING
    close_date: date | None = None


class Deal(BaseModel):
    id: int
    name: str
    organization_id: int | None
    organization: Ref | None
    contact_id: int | None
    contact: Ref | None
    stage: StageName
    value: int
    probability: int
    close_date: date | None
    position: float
    expected: int
    is_late: bool
    created_at: datetime
    updated_at: datetime


class DealDetail(Deal, WhoChanged):
    pass


class DealPage(BaseModel):
    items: list[Deal]
    total: int
    page: int
    page_size: int


class DealImpact(BaseModel):
    activities: int


class MoveRequest(Strict):
    stage: StageName
    after_id: int | None = None


class StageChanges(BaseModel):
    """What a stage change did, so the message can say exactly that (PL4)."""

    stage_changed: bool
    from_stage: StageName | None
    to_stage: StageName | None
    probability: int | None
    close_date_set: date | None
    became_customer: Ref | None


class MoveResult(BaseModel):
    deal: Deal
    changes: StageChanges


# ------------------------------------------------------------------ activities


class ActivityCreate(Strict):
    type: ActivityType = "note"
    description: Description
    occurred_at: datetime | None = None
    follow_up_date: date | None = None
    done: bool = False
    contact_id: int | None = None
    deal_id: int | None = None


class ActivityUpdate(Strict):
    type: ActivityType | MISSING = MISSING
    description: Description | MISSING = MISSING
    occurred_at: datetime | MISSING = MISSING
    follow_up_date: date | None = None
    done: bool | MISSING = MISSING


class Activity(BaseModel):
    id: int
    type: ActivityType
    kind: ActivityKind
    description: str
    occurred_at: datetime
    follow_up_date: date | None
    done: bool
    contact_id: int | None
    deal_id: int | None
    record: RecordRef
    added_by: str | None = Field(description="Who added it, by name, or null for the sample data")
    created_at: datetime
    updated_at: datetime


class TimelinePage(BaseModel):
    items: list[Activity]
    has_more: bool


# ------------------------------------------------------------------ pipeline


class PipelineCard(BaseModel):
    id: int
    name: str
    organization: Ref | None
    value: int
    probability: int
    close_date: date | None
    is_late: bool


class PipelineColumn(BaseModel):
    stage: StageName
    count: int
    value: int
    expected: int | None
    cards: list[PipelineCard]


class BoardFigures(BaseModel):
    count: int
    value: int
    expected: int


class Pipeline(BaseModel):
    board: BoardFigures
    columns: list[PipelineColumn]


# ------------------------------------------------------------------ dashboard


class OpenPipeline(BaseModel):
    count: int
    value: int
    expected: int
    by_stage: list[StageCounts]


class WonFigures(BaseModel):
    count: int
    revenue: int


class MonthFigures(BaseModel):
    month: str = Field(description='The month as "2026-01"')
    revenue: int
    deals: int


class FunnelStage(BaseModel):
    stage: StageName
    count: int
    value: int
    share: int | None = Field(description="Whole percentage of the value of the stage before; null for New")


class FollowUp(BaseModel):
    id: int
    description: str
    follow_up_date: date
    record: RecordRef


class FollowUps(BaseModel):
    overdue: list[FollowUp]
    upcoming: list[FollowUp]


class RecentActivity(BaseModel):
    id: int
    type: ActivityType
    kind: ActivityKind
    description: str
    occurred_at: datetime
    record: RecordRef
    added_by: str | None = Field(description="Who added it, by name, or null for the sample data")


class Dashboard(BaseModel):
    open: OpenPipeline
    won_this_month: WonFigures
    won_last_month: WonFigures
    won_12_months: WonFigures
    months: list[MonthFigures]
    funnel: list[FunnelStage]
    follow_ups: FollowUps
    recent: list[RecentActivity]


class OrganizationHit(BaseModel):
    id: int
    name: str
    industry: str | None


class ContactHit(BaseModel):
    id: int
    name: str
    organization_name: str | None


class DealHit(BaseModel):
    id: int
    name: str
    organization_name: str | None
    stage: StageName


class SearchResults(BaseModel):
    """The top bar's search (SH9): up to 5 of each kind, names that start with the text first."""

    organizations: list[OrganizationHit]
    contacts: list[ContactHit]
    deals: list[DealHit]


class Health(BaseModel):
    status: str
    app: str


def email_ok(value: str) -> bool:
    return re.match(EMAIL_PATTERN, value) is not None
