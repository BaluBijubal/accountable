# Spec: Data model and API

One area of Accountable's spec. [`docs/spec.md`](../spec.md) has the summary, the terms and the [index of areas](../spec.md#areas).

## Design

### Data model

The same tables live in SQLite in local mode and the tests, and in Postgres on Supabase in the built app, through SQLAlchemy Core. Alembic's migrations, in `backend/accountable/migrations/`, make and change them on both (RN10, concern 14). Only `db.py` holds what applies to one database:

- **SQLite:** every connection switches on foreign keys, WAL mode and a 5-second busy timeout, so a reset can run while the app is open. Writes start with `BEGIN IMMEDIATE`. Python's `lower()` takes the place of SQLite's own, which only knows A to Z, so search ignores case the way Postgres's does (concern 15).
- **Postgres:** each write takes one transaction-level lock first (`pg_advisory_xact_lock`), so writes run one at a time, as they do on SQLite, and the rules see the data the way the tests do. For a small team, the wait is a few milliseconds at most. Every table has row level security switched on with no policies, so Supabase's Data API finds nothing in them (concern 29); the backend owns the tables, so it isn't restricted.

Dates and times are stored without a time zone, in the backend's (concern 23): as ISO text on SQLite, and as `date` and `timestamp` on Postgres. CHECK constraints hold the allowed values below.

**people**

| Column | Type | Notes |
|---|---|---|
| id | text | primary key: the Supabase user's id, or `local:` and the email for a stand-in person |
| display_name | text | optional, up to 200 characters, from the user metadata |
| email | text | required, up to 200 characters |
| updated_at | datetime | when the name or email last changed here |

A person is never deleted, so their name stays on what they added (PE3).

**organizations**

| Column | Type | Notes |
|---|---|---|
| id | integer | primary key |
| name | text | required, up to 200 characters |
| website, industry | text | optional, up to 200 characters |
| notes | text | optional, up to 10,000 characters |
| created_at, updated_at | datetime | |
| created_by, updated_by | text | the people who added it and last changed it (PE2); empty for the sample data |

**contacts**

| Column | Type | Notes |
|---|---|---|
| id | integer | primary key |
| name | text | required |
| email, phone, job_title | text | optional |
| organization_id | integer | optional; set to empty when the organization is deleted |
| status | text | `lead`, `qualified` or `customer`; `lead` by default |
| created_at, updated_at | datetime | |
| created_by, updated_by | text | as above |

**deals**

| Column | Type | Notes |
|---|---|---|
| id | integer | primary key |
| name | text | required |
| organization_id | integer | required on create; set to empty when the organization is deleted |
| contact_id | integer | main contact, optional; set to empty when the contact is deleted |
| stage | text | `new`, `qualified`, `proposal`, `negotiation`, `won` or `lost` |
| value | integer | whole US dollars, 0 to 1,000,000,000 |
| probability | integer | 0 to 100 |
| close_date | date | optional |
| position | real | order within its column, smallest at the top |
| furthest_stage | text | see Terms; never shown |
| created_at, updated_at | datetime | |
| created_by, updated_by | text | as above |

**activities**

| Column | Type | Notes |
|---|---|---|
| id | integer | primary key |
| type | text | `note`, `call` or `email` |
| kind | text | `logged`, `stage_change` or `became_customer` |
| description | text | required, up to 10,000 characters |
| occurred_at | datetime | the When |
| follow_up_date | date | optional |
| done | boolean | false by default |
| contact_id | integer | deleted along with its contact |
| deal_id | integer | deleted along with its deal |
| created_at, updated_at | datetime | |
| created_by, updated_by | text | as above |

Exactly one of `contact_id` and `deal_id` is set. Every `created_by` and `updated_by` refers to `people`. They're empty only for the sample data, and for records in a local database made before this was recorded (concern 27). Indexes cover every foreign key but those to `people`, `(stage, position)`, `close_date`, `occurred_at`, and `follow_up_date` for follow-ups that aren't done.

### API

All JSON, under `/api`. Every route but `/api/health` and `/api/config` needs a signed-in person's token, sent as `Authorization: Bearer …` (SI1). The backend answers only requests addressed to `127.0.0.1`, `localhost` or, on Render, its own onrender.com address, and refuses others with 400.

Errors:

- A missing or invalid token is 401: `{"detail": "Sign in to continue"}`.
- A missing record is 404: `{"detail": "Deal not found"}`.
- A failed check, or a broken rule such as a won deal closing after today, is 422: `{"detail": [{"field": "value", "message": "Enter a value"}]}`. The messages are the same plain English as the frontend's Zod schemas.
- If the database can't be reached, 503: `{"detail": "Accountable can't reach its database. Try again in a minute."}`.
- If Supabase's signing keys can't be fetched to check a token, 503: `{"detail": "Accountable can't reach its sign-in service. Try again in a minute."}`.

A record read on its own carries `added_by` and `changed_by`, and each timeline and Recent activity entry carries `added_by`: the person's name (PE1), or null for the sample data.

| Method and path | Purpose |
|---|---|
| `GET /api/health` | Is the backend up (SH5). Needs no token. |
| `GET /api/config` | `{supabase_url, supabase_publishable_key, utc_offset}`. The first two are for the built app's sign-in, and both are null in local mode. `utc_offset` is the minutes the team's clock is ahead of UTC, so the activity form can start at the team's now (concern 23). Needs no token. |
| `GET /api/me` | The signed-in person, `{name, email}`, for the menu (SH10). It also brings their name and email in `people` up to date (PE1). |
| `GET /api/search?q=` | The top bar's search (SH9): `{organizations, contacts, deals}`, each a list of up to 5 with `id` and `name`, plus `industry` for organizations, `organization_name` for contacts, and `organization_name` and `stage` for deals |
| `GET /api/organizations?q=&sort=&dir=&page=` | One page of the table: `{items, total, page, page_size}`. Rows include the number of contacts, open deals and open value. A page past the end returns the last page. |
| `POST /api/organizations`, `GET/PATCH/DELETE /api/organizations/{id}` | Add, read, edit, delete. Reading includes `open_count`, `open_value`, `won_value` (all time), its contacts and its deals. |
| `GET /api/organizations/{id}/delete-impact` | `{contacts, deals}` |
| `GET /api/organizations/options?q=` | Up to 20 `{id, name}` for pickers |
| `GET /api/organizations/industries` | The industries already in use (FM2) |
| `GET /api/contacts?q=&status=&sort=&dir=&page=` | As above, plus `status_counts` for the current search, ignoring the status filter |
| `POST`, `GET/PATCH/DELETE /api/contacts/{id}`, `.../delete-impact`, `/api/contacts/options?q=&organization_id=` | As above. Reading includes the organization and the deals where they're main contact. Delete impact is `{deals, activities}`. |
| `GET /api/deals?q=&sort=&dir=&page=` | As above; each row includes `expected` and `is_late` |
| `POST`, `GET/PATCH/DELETE /api/deals/{id}`, `.../delete-impact` | As above; a PATCH that changes the stage applies the stage rules. Delete impact is `{activities}`. |
| `POST /api/deals/{id}/move` | `{stage, after_id}` (`after_id` empty = top; otherwise a deal at that stage). Returns `{deal, changes}`, so the message can say what changed (PL4). |
| `GET /api/{organizations,contacts,deals}/{id}/timeline?offset=` | `{items, has_more}`, 50 at a time, newest first by `occurred_at` then `id`. Each item names the record it was logged on. |
| `POST /api/activities`, `PATCH/DELETE /api/activities/{id}` | Log, edit, delete; ticking done is a PATCH. A When sent with an offset, such as `Z`, is stored as the team's time it names (`clock.team_time`); one without is taken as the team's time already (concern 23). |
| `GET /api/pipeline` | Six columns of cards with their figures, and the board's figures. Won and Lost hold the last 30 days, with `expected` null. |
| `GET /api/dashboard` | Every dashboard figure in one reply |
