# Spec: Data model and API

One area of Accountable's spec. [`docs/spec.md`](../spec.md) has the summary, the terms and the [index of areas](../spec.md#areas).

## Design

### Data model

SQLite. Every connection switches on foreign keys, WAL mode and a 5-second busy timeout, so a reset can run while the app is open. Writes start with `BEGIN IMMEDIATE`. Dates are stored as ISO text, and times are local to the computer. CHECK constraints hold the allowed values below.

**organizations**

| Column | Type | Notes |
|---|---|---|
| id | integer | primary key |
| name | text | required, up to 200 characters |
| website, industry | text | optional, up to 200 characters |
| notes | text | optional, up to 10,000 characters |
| created_at, updated_at | datetime | |

**contacts**

| Column | Type | Notes |
|---|---|---|
| id | integer | primary key |
| name | text | required |
| email, phone, job_title | text | optional |
| organization_id | integer | optional; set to empty when the organization is deleted |
| status | text | `lead`, `qualified` or `customer`; `lead` by default |
| created_at, updated_at | datetime | |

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

Exactly one of `contact_id` and `deal_id` is set. Indexes cover every foreign key, `(stage, position)`, `close_date`, `occurred_at`, and `follow_up_date` for follow-ups that aren't done.

### API

All JSON, under `/api`. The backend answers only requests addressed to `127.0.0.1` or `localhost`, and refuses others with 400.

Errors:

- A missing record is 404: `{"detail": "Deal not found"}`.
- A failed check, or a broken rule such as a won deal closing after today, is 422: `{"detail": [{"field": "value", "message": "Enter a value"}]}`. The messages are the same plain English as the frontend's Zod schemas.

| Method and path | Purpose |
|---|---|
| `GET /api/health` | Is the backend up (SH5) |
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
| `POST /api/activities`, `PATCH/DELETE /api/activities/{id}` | Log, edit, delete; ticking done is a PATCH |
| `GET /api/pipeline` | Six columns of cards with their figures, and the board's figures. Won and Lost hold the last 30 days, with `expected` null. |
| `GET /api/dashboard` | Every dashboard figure in one reply |
