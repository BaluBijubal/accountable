# Spec: the Accountable MVP

`docs/intent.md` says what we're building and why. This spec turns it into requirements (Part 1) and a design (Part 2). If the two disagree, the intent wins and this file gets corrected. The chosen look is `docs/mockups/4-chosen-design.html`, described under [Chosen design](#chosen-design).

## Concerns

### Decided

The project owner accepted the recommendation on each of these.

1. **Six stages, five brand colors: the open stages keep the brand's order.** The four open stages take the brand order: New is Sea Green, Qualified Marigold, Proposal Coral and Negotiation Cerulean. Won is Midnight, and Lost is a neutral grey (`#7D939B`). Raspberry is kept for things that need attention: late deals, overdue follow-ups and Delete.
2. **The funnel uses each deal's furthest stage.** A lost deal only says Lost, not how far it got. The automatic stage-change entries can be edited and deleted, so they can't be relied on. So each deal stores the furthest stage it has reached, which is never shown or edited. Each funnel bar is the value of the deals created in the last 12 months that got at least that far, so the funnel narrows from New to Won.
3. **Small white text sits on slightly darker Cerulean and Raspberry.** White text on the exact brand colors is 3.96:1 and 3.62:1, below the usual 4.5:1 for small text. So buttons and chips with small white text use `#1080A6` and `#D23E62`, which look almost the same. This is an agreed exception to the brand. Fills with no text on them (chart bars, column dots, probability bars) keep the exact brand colors. The funnel's Negotiation band carries white text, so it uses `#1080A6`. The darker text shades are under [Color tokens](#color-tokens).
4. **The reset command asks first.** `npm run seed` replaces all real data with the sample data, and there's no backup or undo. So it says what will be lost ("This deletes 212 organizations, 640 contacts, ...") and asks you to type `yes`. `npm run seed -- --yes` skips the question.
5. **A deal that lost its organization can be saved without one.** Fixing its value doesn't force a choice first. A new deal must still have an organization.
6. **Timelines follow the links as they are now.** A deal's activities show in the timeline of whoever is its main contact now, and a contact's activities show in their current organization's timeline. If a deal's main contact changes, its history moves to the new contact.

### Worth knowing

7. **Only Windows and Chrome will be tested.** Windows is the computer this is built on, and Chrome is what the end-to-end tests use. The code avoids anything platform-specific, so Mac, Linux, Safari and Firefox should work, but nobody will have checked them.
8. **The fonts come from npm packages, not Google Fonts.** The brand says Google Fonts, but the intent says no internet. The Fontsource packages hold the same three fonts, so they look the same and work offline.
9. **The first start needs the internet once.** You need Node 24 or later and uv installed. `npm run dev` installs everything else the first time it runs. After that, Accountable never needs a connection.
10. **There's no backup, export or undo.** Everything lives in one file, `data/accountable.db`. Copying that file is the backup. Moving a deal back out of Won doesn't undo the win: as the intent says, the contact stays a customer. The close date also stays at the day it was won, so the deal shows as late from the next day until it gets a new date. The message after each drop says what changed.
11. **The brand's light colors are faint as chart fills.** Against white, Sea Green is 1.89:1, Marigold 1.62:1 and Coral 2.35:1, below the 3:1 usually asked of chart marks. So no chart relies on color alone: every bar and stage has its name and value beside it or on hover, and neighbouring segments are separated by a white gap.
12. **The board can get long.** A few thousand deals could mean several hundred open cards. The board shows every open deal, each column scrolls on its own, and a test drags cards with 1,000 on the board. If dragging is slow at that size, columns draw cards only as they scroll into view.
13. **The sample data ages.** Its dates are set relative to the day it's seeded, so it looks current right after a reset and older as time passes.
14. **There are no database migrations in the MVP.** The tables are created when the database is new. A later change to the tables will need migrations; the move to Supabase brings them.

### Calls made where the intent was silent

The project owner agreed to these.

- A deal's close date is optional. A deal without one is never late.
- Values are whole US dollars, $0 or more. Probabilities are whole percentages from 0 to 100.
- A won or lost deal's close date can't be after today. Otherwise its revenue would sit in a month the charts don't show yet.
- Changing the stage in the deal form works like a drag. The probability changes to the new stage's usual one, and Won or Lost fills in today as the close date. Both can be changed before saving.
- A deal whose stage changes anywhere but the board goes to the top of its new column, and so does a new deal.
- A deal added straight into Won counts as won, so its main contact becomes a customer. It gets no stage-change entry, because nothing moved.
- Changing a deal's organization clears its main contact if that contact isn't at the new organization. A main contact who later moves to another organization stays on the deal.
- The deal stage Qualified and the contact status Qualified are unrelated. Only a win changes a contact's status, and nothing changes it back.
- New contacts start as Lead. New deals start at New, or at the stage of the column they're added in.
- The organization and contact pickers can add a missing record by name without leaving the form.
- An activity needs a description. Its time starts at now. Done can only be ticked once there's a follow-up date.
- Ticking a follow-up as done shows a message with Undo, since a tick box is easy to hit by mistake.
- Creating or editing a record adds no automatic entry. Only stage changes and becoming a customer do.
- Recent activity on the dashboard shows the 10 latest entries up to now. An entry dated in the future waits until its time comes.
- Overdue follow-ups list oldest first, and upcoming ones soonest first.
- Timelines show 50 entries, then Show more.
- The Won and Lost columns show their count and total value, with no expected revenue, which would just repeat the value or show $0.
- The charts and the funnel cover the last 12 months.
- Search matches any part of the searched fields and ignores case. Stage sorts in pipeline order, Status sorts Lead, Qualified, Customer, and blanks always sort last.
- Search, sort, filter and page are kept in the address, so a refresh or Back keeps them.
- Dates are in US style: Dec 1, 2026.
- `npm run dev` opens the browser at the dashboard once the app is ready.
- Accountable only accepts connections from the computer it runs on, since it has no sign-in.

---

# Part 1: Requirements

The "Not in the MVP" list in `docs/intent.md` applies throughout.

## Terms

| Term | Meaning |
|---|---|
| Today | The date on the computer running Accountable |
| Open deal | A deal at New, Qualified, Proposal or Negotiation |
| Closed deal | A deal at Won or Lost |
| Late deal | An open deal whose close date is before today. A deal due today isn't late. |
| Open pipeline | The total value of the open deals |
| Expected revenue | For each open deal, value times probability, rounded to the nearest dollar (halves round up), then added up |
| Month won | The calendar month of a Won deal's close date |
| Last 12 months | This calendar month and the 11 before it |
| Last 30 days | Today and the 29 days before it |
| Overdue follow-up | Not done, with a follow-up date before today |
| Upcoming follow-up | Not done, with a follow-up date from today to 7 days from today |
| Furthest stage | The furthest stage a deal has reached, in the order New, Qualified, Proposal, Negotiation, Won. Lost isn't a step in this order. |
| Automatic entry | A timeline entry Accountable writes itself: a stage change, or a contact becoming a customer |

## App shell

- **SH1.** Every screen has navigation to the five sections: Dashboard, Organizations, Contacts, Deals and Pipeline. The current section is highlighted, and the app opens on the Dashboard.
- **SH2.** Every section and record has its own address: `/`, `/organizations`, `/organizations/:id`, `/contacts`, `/contacts/:id`, `/deals`, `/deals/:id` and `/pipeline`. Refresh, Back and Forward all work.
- **SH3.** Light mode only. It's designed for screens 1280px wide and up, and nothing overlaps down to 1024px. There's no phone layout. Below 1360px wide, the navigation rail shrinks to its icons, with the section names as tooltips, so the pipeline's six columns keep their width.
- **SH4.** Opening a record that no longer exists shows "This deal no longer exists" (or "organization" or "contact") with a link back to its section. An unknown address shows "Page not found" with a link to the Dashboard.
- **SH5.** If the backend can't be reached, a message says Accountable has stopped and to start it again with `npm run dev`. There's never a blank screen.
- **SH6.** If a save fails, the screen goes back to how it was and says what went wrong. Nothing looks saved when it isn't.

## Tables

These apply to the Organizations, Contacts and Deals tables.

- **TB1.** Columns:
  - Organizations: Name, Industry, Website, Contacts, Open deals and Open value.
  - Contacts: Name, Organization, Job title, Email, Phone and Status.
  - Deals: Name, Organization, Main contact, Stage, Value, Probability and Close date.
- **TB2.** The search box matches any part of these fields, ignoring case:
  - Organizations: name, industry and website.
  - Contacts: name, email, phone, job title and organization name.
  - Deals: name, organization name and main contact name.

  Results update shortly after you stop typing, and searching goes back to page 1.
- **TB3.** Clicking a column heading sorts by that column, and clicking again reverses the order. The arrow shows which way it's sorted. By default, organizations and contacts sort by name from A to Z, and deals by close date, soonest first.
- **TB4.** Each page has 25 rows. The pager shows "26–50 of 2,340", Previous, Next and page numbers. Searching, sorting, filtering and paging cover every record, not just the page on screen.
- **TB5.** Each table has an Add button ("Add organization", "Add contact", "Add deal"). Each row has Edit and Delete. A record's name opens its page, and a linked name opens that record's page.
- **TB6.** Contacts has a status filter (All, Lead, Qualified, Customer), each with its count. It works together with the search.
- **TB7.** A late deal shows a Late chip beside its close date. A cleared link shows "No organization" or "No contact".
- **TB8.** With no records, a table says "No deals yet" and shows the Add button. With no matches, it says "No deals match "acme"" and offers Clear search.

## Adding and editing

- **FM1.** Add and Edit open the same form in a dialog. Required fields are marked. Saving with one missing says what's needed beside that field, for example "Enter a value".
- **FM2.** The organization form has Name (required), Website, Industry and Notes. Industry suggests the industries already in use.
- **FM3.** The contact form has Name (required), Organization, Job title, Email, Phone and Status (Lead to start with). An email, if given, must look like one.
- **FM4.** The deal form has these fields:
  - Name, Organization and Value, which are required. Value is in whole US dollars.
  - Main contact, chosen from the chosen organization's contacts. It's empty until an organization is chosen.
  - Stage, which starts at New.
  - Probability, which starts at the stage's usual one.
  - Close date.
- **FM5.** An existing deal with no organization can be saved without one (concern 5).
- **FM6.** Changing the stage in the form sets the probability to the new stage's usual one. Choosing Won or Lost fills in today as the close date. Both can be changed before saving, but a Won or Lost close date can't be after today.
- **FM7.** The organization and contact pickers search as you type. They offer "Add "Name"" to create a record with just that name.
- **FM8.** After a save, the change shows at once everywhere it appears (tables, record pages, the board and the dashboard) without a reload. A short message confirms it, such as "Deal added", with a link to open the new record.
- **FM9.** Cancel or Escape closes the form. If anything was typed, it asks "Discard changes?" first.

## Deleting

- **DE1.** Delete asks first. The dialog names the record and says, with counts, what happens to the linked records. Counts of zero are left out.
  - "Delete Brightwater Clinics? Its 4 contacts and 6 deals will be kept, with no organization. This can't be undone."
  - "Delete Maya Chen? The 2 deals with Maya Chen as main contact will be kept, with no main contact. The 9 activities logged on Maya Chen will be deleted. This can't be undone."
  - "Delete Brightwater annual subscription? Its 5 activities will be deleted. This can't be undone."
  - "Delete this activity? This can't be undone."
- **DE2.** The dialog's Delete button is Raspberry. Cancel has focus when the dialog opens.
- **DE3.** Deleting from a record's page goes back to its table.
- **DE4.** Deleting an organization clears it from its contacts and deals. Deleting a contact clears it as main contact on its deals. Activities logged on a deal stay with the deal. Activities logged on the deleted contact, or on the deleted deal, are deleted with it.

## Stage changes

These apply wherever the stage changes: on the board, in the deal form or on the deal's page.

- **ST1.** A deal that moves takes the new stage's usual probability: New 10%, Qualified 25%, Proposal 50%, Negotiation 75%, Won 100% and Lost 0%. A probability typed in by hand stays until the next stage change.
- **ST2.** Moving to Won or Lost sets the close date to today.
- **ST3.** Moving to Won makes the main contact a customer if they weren't one already. An automatic entry on the contact says "Became a customer when Brightwater annual subscription was won". A deal with no main contact changes no contact. Moving out of Won leaves the contact as they are.
- **ST4.** Every stage change adds an automatic entry on the deal, dated now, such as "Moved from Proposal to Negotiation".
- **ST5.** A deal added straight into Won or Lost gets today as its close date. Added into Won, it also makes its main contact a customer, as in ST3. It gets no stage-change entry.
- **ST6.** Moving out of Won or Lost keeps the close date as it is.
- **ST7.** Each move updates the deal's furthest stage (concern 2).

## Activities and timelines

- **AC1.** Contact and deal pages have Log activity. Its form has:
  - Type: Note, Call or Email. It starts at Note.
  - Description, which is required.
  - When: a date and time, which starts at now.
  - Follow-up date, which is optional.
  - Done, which appears once there's a follow-up date.
- **AC2.** A timeline lists its entries newest first by When. Each entry shows:
  - an icon for its type,
  - the description and when it happened,
  - its follow-up, if any: "Due Dec 4", "Due today", "3 days overdue" or "Done",
  - and, outside the record it was logged on, where it was logged: "on Brightwater annual subscription" or "with Maya Chen".
- **AC3.** What each timeline shows (each entry appears once):
  - A deal: the entries logged on it.
  - A contact: the entries logged on them, plus those logged on deals where they're now the main contact.
  - An organization: the entries logged on its current contacts and on its current deals.
- **AC4.** Every entry, automatic ones included, can be edited with the same form and deleted. Automatic entries have their own icon.
- **AC5.** A follow-up can be ticked as done in a timeline or on the dashboard. A message confirms it and offers Undo.
- **AC6.** A timeline shows 50 entries at first, then Show more.

## Record pages

- **RP1.** An organization's page shows:
  - its name, industry, website (which opens in a new tab) and notes,
  - its open pipeline and revenue won,
  - its contacts (name, job title and status) and its deals (name, stage, value, close date and Late),
  - its timeline.

  It has Edit and Delete, and Add contact and Add deal, which start with this organization filled in.
- **RP2.** A contact's page shows:
  - their details and a status chip,
  - their organization ("No organization" if there's none),
  - the deals where they're the main contact,
  - their timeline.

  It has Log activity, Edit and Delete.
- **RP3.** A deal's page shows:
  - its name, stage, value and probability,
  - its expected revenue, while it's open,
  - its close date, with Late if it's late,
  - its organization and main contact,
  - a row of the six stages, where clicking one moves the deal as in ST1 to ST4,
  - its timeline.

  It has Log activity, Edit and Delete.
- **RP4.** Lists of linked records on a page show every record. They aren't paged, and they scroll if they're long.

## Pipeline

- **PL1.** There are six columns, in stage order. The open columns show every open deal. The Won and Lost columns show the deals whose close date is in the last 30 days, and say "Last 30 days".
- **PL2.** A card shows the deal's name, organization ("No organization" if none), value, close date and probability. The probability also shows as a thin bar in the stage's color. A late deal has a Late chip beside its value and its close date in Raspberry. A won or lost card shows "Won Dec 1" or "Lost Nov 28" in place of the date and probability. Clicking a card opens the deal.
- **PL3.** A card can be dragged into any column, at any position, including another place in its own column. The other cards make room while it's dragged. It stays where it was dropped, including after a refresh.
- **PL4.** Dropping a card in another column applies ST1 to ST4, and a message says what changed: "Moved to Won. Close date set to Dec 1, 2026. Maya Chen is now a customer."
- **PL5.** The figures:
  - The board shows the number of open deals, the open pipeline and the expected revenue.
  - Each open column shows its count, total value and expected revenue.
  - Won and Lost show their count and total value.

  They all change as soon as a card moves.
- **PL6.** Each column has Add deal, which opens the deal form at that column's stage. The new deal goes to the top of the column.
- **PL7.** Each column scrolls on its own, and the board's and the columns' headings stay in view.
- **PL8.** Cards can also be moved with the keyboard: Space to pick one up, the arrow keys to move it and Space to drop it.

## Dashboard

- **DB1.** Headline figures:
  - Open pipeline: its value and the number of open deals, with a band showing how it splits across the four open stages.
  - Expected revenue.
  - Won this month: the revenue and number of deals, with last month's beside them.
  - Won in the last 12 months: the revenue and number of deals.
- **DB2.** A bar chart of revenue won each month over the last 12 months. This month's bar is marked "So far".
- **DB3.** A line chart of the number of deals won each month over the last 12 months. Hovering over a month in either chart shows that month's revenue won and deals won.
- **DB4.** A sales funnel. For each stage from New to Won, it shows the value and number of the deals created in the last 12 months that reached at least that stage. It also shows the share of value carried on from the stage before (concern 2).
- **DB5.** Follow-ups are in two groups:
  - Overdue: oldest first, with its count in Raspberry.
  - Next 7 days: the upcoming ones, soonest first.

  Each one shows a tick box, its description, a link to its contact or deal, and its due date. The panel scrolls if the list is long.
- **DB6.** Recent activity lists the 10 latest entries up to now, automatic ones included. Each one links to its record.
- **DB7.** The figures match the data and change without a reload after any change anywhere.
- **DB8.** With no data at all, the charts show 12 months at zero and the panels say "No follow-ups due" and "No activity yet".

## Sample data

- **SD1.** The sample data is for a fictional B2B software company that sells annual subscriptions and setup projects. Every name is made up.
- **SD2.** About 30 organizations across at least eight industries, such as healthcare, logistics, retail, manufacturing, financial services, education, hospitality and construction. A few have no website or notes.
- **SD3.** About 90 contacts at every status. A few have no organization. Every main contact of a won deal is a customer.
- **SD4.** About 90 deals of $5,000 to $150,000:
  - About 35 open deals across the four open stages. Several are late, and several are due to close in the next three months.
  - About 35 won over the last 12 months, with at least one win every month and a gentle rise.
  - About 20 lost.
  - Among the won and lost, at least 4 won and 3 lost in the last 30 days.
- **SD5.** About 300 activities over the year: notes, calls and emails, stage-change entries that match each deal's history, and became-a-customer entries. About 6 follow-ups are overdue and about 8 upcoming. Some are due later, and some are done.
- **SD6.** Dates are set relative to the day the data is seeded. Seeding twice on the same day gives the same data.
- **SD7.** `npm run seed -- --large` makes a large data set for speed checks: about 3,000 organizations, contacts and deals and 6,000 activities, following the same rules.

## Running and keeping data

- **RN1.** With Node 24 or later and uv installed, `npm run dev` installs whatever is missing, starts the backend and the frontend, and opens the dashboard in the browser.
- **RN2.** The data lives in `data/accountable.db`, which git ignores. A new database is created and filled with the sample data on the first start.
- **RN3.** Every change is saved before the screen confirms it, and is still there after a refresh or a restart.
- **RN4.** `npm run seed` resets the data to the sample data after asking (concern 4). It works while the app is running, and a refresh shows the reset data.
- **RN5.** The same commands work on Windows, Mac and Linux.
- **RN6.** After the first install, nothing needs the internet. The fonts are bundled and there are no CDN links.

## Speed

- **PF1.** With the large data set, every screen shows its data within a second of opening. Searching, sorting and paging a table take under half a second.
- **PF2.** Edits, drags, ticks and new records show on screen at once, before the server replies. If the save fails, they go back as they were, with a message.
- **PF3.** Dragging stays smooth with 1,000 cards on the board.

## Quality

- **QA1.** The browser console shows no errors or warnings on any screen during normal use.
- **QA2.** Every action can be done with the keyboard, and focus is always visible.
- **QA3.** Text has a contrast of at least 4.5:1, or 3:1 for large text, using the shades under [Color tokens](#color-tokens).
- **QA4.** Every screen follows the brand skill and the visual design below.

---

# Part 2: Design

## Architecture

```
Browser ── React app (Vite, localhost:5173)
              │  /api/* is proxied
              ▼
           FastAPI (uvicorn, 127.0.0.1:8000)
              │  SQLAlchemy Core
              ▼
           SQLite: data/accountable.db
```

- The backend owns every rule: stage changes, deletes, timelines and the dashboard's figures. Each request runs in one transaction, so a change is either saved whole or not at all.
- The frontend shows the data and sends changes. To update the screen at once (PF2), it repeats a few calculations, such as column totals and expected revenue. The server's answer then replaces them.
- Paging, search and sort all happen in SQL, so screens stay fast however many records there are.

### Repo layout

```
package.json            npm workspaces (frontend), scripts: dev, test, seed
scripts/dev.mjs         installs what's missing, starts both servers, opens the browser
pyproject.toml, uv.lock
backend/accountable/    FastAPI app: db.py (tables), rules.py, routers/, dashboard.py, seed.py
backend/tests/          pytest
frontend/               React + Vite + TypeScript, Vitest tests beside the code
e2e/                    Playwright tests
data/                   the database (git-ignored)
```

## Libraries

| Need | Library |
|---|---|
| Routing | React Router |
| Server data, caching, instant updates | TanStack Query |
| Tables (sorting and paging done on the server) | TanStack Table |
| Charts | Recharts |
| Drag and drop | dnd-kit (`@dnd-kit/core`, `@dnd-kit/sortable`) |
| Forms and checks | React Hook Form with Zod |
| Dialogs, menus, popovers, tooltips | Radix UI primitives |
| Searchable pickers | cmdk, inside a Radix popover |
| Messages | Sonner |
| Dates | date-fns |
| Icons | lucide-react |
| Fonts | Fontsource: Instrument Sans, Instrument Serif and JetBrains Mono |
| Backend | FastAPI, Pydantic, SQLAlchemy Core, uvicorn |
| Tests | Vitest with Testing Library, pytest with FastAPI's TestClient, Playwright Test |

Styling is plain CSS Modules, with the design tokens as CSS custom properties in `tokens.css`.

## Data model

SQLite with foreign keys switched on for every connection. Dates are stored as ISO text, and times are local to the computer.

**organizations**

| Column | Type | Notes |
|---|---|---|
| id | integer | primary key |
| name | text | required |
| website, industry, notes | text | optional |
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
| value | integer | whole US dollars, 0 or more |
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
| description | text | required |
| occurred_at | datetime | the When |
| follow_up_date | date | optional |
| done | boolean | false by default |
| contact_id | integer | deleted along with its contact |
| deal_id | integer | deleted along with its deal |
| created_at, updated_at | datetime | |

Exactly one of `contact_id` and `deal_id` is set. Indexes cover every foreign key, `(stage, position)`, `close_date`, `occurred_at`, and `follow_up_date` for follow-ups that aren't done.

## Backend rules

All of these live in `rules.py` and run inside the request's transaction.

- **Stage change** (ST1 to ST4, ST7):
  - The probability becomes the stage's usual one, unless the same request sets one.
  - Won or Lost sets the close date to today, unless the same request gives one, which must not be after today.
  - Won makes the main contact a customer and logs a `became_customer` entry.
  - A `stage_change` entry is logged on the deal.
  - The furthest stage moves forward if the new stage is further along.
- **Position**:
  - A dropped card's position is halfway between the cards above and below it.
  - At the top of a column, it's 1 less than the first card's. In an empty column, it's 0.
  - If two positions get closer than 0.000001, the column is renumbered 1, 2, 3 in the same transaction.
  - A stage change from anywhere but the board puts the deal at the top.
- **Delete**:
  - The database's own rules do the unlinking (`SET NULL`) and the cascade to activities.
  - The delete-impact endpoint counts what will happen before the dialog opens.
- **Expected revenue**: `(value * probability + 50) // 100` for each deal, then summed. This is whole-number arithmetic, matched exactly in the frontend's `expectedRevenue()`.

## API

All JSON, under `/api`. Errors come back as `{"detail": ...}`: 404 for a missing record, and 422 with a message for each field.

| Method and path | Purpose |
|---|---|
| `GET /api/health` | Is the backend up (SH5) |
| `GET /api/organizations?q=&sort=&dir=&page=` | One page of the table: `{items, total, page, page_size}` |
| `POST /api/organizations`, `GET/PATCH/DELETE /api/organizations/{id}` | Add, read, edit, delete |
| `GET /api/organizations/{id}/delete-impact` | `{contacts, deals}` |
| `GET /api/organizations/options?q=` | Up to 20 `{id, name}` for pickers |
| `GET /api/contacts?q=&status=&sort=&dir=&page=` | As above, plus `status_counts` |
| `POST`, `GET/PATCH/DELETE /api/contacts/{id}`, `.../delete-impact`, `/api/contacts/options?q=&organization_id=` | As above |
| `GET /api/deals?q=&sort=&dir=&page=` | As above; each row includes `is_late` |
| `POST`, `GET/PATCH/DELETE /api/deals/{id}`, `.../delete-impact` | As above; a PATCH that changes the stage applies the stage rules |
| `POST /api/deals/{id}/move` | `{stage, after_id}` (`after_id` empty = top); returns the deal and what changed |
| `GET /api/{organizations,contacts,deals}/{id}/timeline?offset=` | 50 entries at a time, newest first |
| `POST /api/activities`, `PATCH/DELETE /api/activities/{id}` | Log, edit, delete; ticking done is a PATCH |
| `GET /api/pipeline` | Six columns of cards with their figures, and the board's figures |
| `GET /api/dashboard` | Every dashboard figure in one reply |

## Frontend

- **Data:** each screen reads through TanStack Query hooks in `frontend/src/api/`. A change updates the cached data at once and then invalidates whatever it affects. For example, a move invalidates the pipeline, the deal, the deals table, the dashboard and the affected timelines. So going back to a screen shows its data straight away and refreshes it quietly.
- **Tables:** one shared `DataTable` on TanStack Table, in manual mode, so the server sorts and pages. The search, sort, filter and page live in the address.
- **Pipeline:** dnd-kit with a sortable list per column and the keyboard sensor on. A drop updates the cache at once, so the card stays put and the totals change, then it calls `move`.
- **Forms:** React Hook Form with a Zod schema per record. The schemas match the backend's checks.
- **Formatting:** one module formats money, dates and percentages, so they look the same everywhere.

## Screens

The chosen design, `docs/mockups/4-chosen-design.html`, sets the layout and look of the shell, the dashboard and the pipeline. The other screens follow it. This section sets what each screen holds.

- **Shell:**
  - A Midnight navigation rail, 216px wide, runs down the left of every screen. It has the Accountable mark and name at the top, then the five sections, each with its icon.
  - Section names are Sea Mist. The current one is a Sea Green pill with Midnight text.
  - The rail is set apart from the page by its color, not by a line. Below 1360px wide it shrinks to its icons (SH3).
  - The page title sits at the top left of the page.
- **Dashboard,** with every panel white on the page background:
  - The page title, with the date on the right in Instrument Serif italic.
  - Four headline panels in a row. Open pipeline is the widest: its figure, the number of open deals, the band split by stage, and a two-by-two legend with each stage's value. Expected revenue, Won this month (with last month beside it) and Won in the last 12 months follow.
  - The revenue-won bar chart, about two-thirds wide, beside the deals-won line chart.
  - The sales funnel beside the follow-ups, at equal width and height. The follow-ups list scrolls inside its panel, under Overdue and Next 7 days, with the counts as chips in the panel's header.
  - Recent activity across the full width, in two columns, each entry with a tinted icon for its type.
- **Tables:** the title with a count ("Deals · 2,340"), then search, the status filter on Contacts and Add on one line. The table follows, with the pager under it. Rows are 44px high. Numbers are right-aligned in JetBrains Mono. Edit and Delete are icon buttons at the end of each row, with their names as tooltips.
- **Record pages:** a header with the name, chips and actions, then the details and linked records on the left and the timeline on the right.
- **Pipeline:**
  - The page title, with the board's figures beside it (open deals, open pipeline and expected revenue) and Add deal on the right.
  - Six columns of equal width, straight on the page background.
  - Each column's heading is a rounded block in a light tint of its stage color. It shows the stage's dot, name and count, the total value, and either the expected revenue or "Last 30 days". A white + button in its corner adds a deal at that stage.
  - The cards are white, as in PL2, and each column scrolls on its own.
  - A dragged card tilts slightly and lifts with a stronger shadow. Its old place fades, and the drop position opens up as a gap.
- **Messages:** a white pill with a Sea Green tick, centred at the bottom of the page and clear of the rail. It goes after a few seconds, or stays until you close it if it offers Undo.

## Visual design

### Color tokens

| Token | Value | Use |
|---|---|---|
| `--page` | `#F0F4F5` | page background |
| `--panel` | `#FFFFFF` | panels, cards, dialogs |
| `--ink` | `#073B4C` | Midnight: main text (12.1:1 on white) |
| `--ink-muted` | `#52717C` | secondary text and labels (5.2:1 on white, 4.7:1 on the page) |
| `--line` | `#E3EAEC` | dividers inside panels, chart gridlines |
| `--primary` | `#06D6A0` | Sea Green: main buttons, with Midnight text (6.4:1) |
| `--secondary` | `#FFC145` | Marigold, with Midnight text (7.5:1) |
| `--tertiary` | `#F78C6B` | Coral, with Midnight text (5.1:1) |
| `--info` | `#118AB2` | Cerulean: fills and chart lines |
| `--alert` | `#EF476F` | Raspberry: fills and alert dots |
| `--info-strong` | `#1080A6` | Cerulean under small white text (4.5:1) |
| `--alert-strong` | `#D23E62` | Raspberry under small white text: Delete, Late, Overdue (4.6:1) |
| `--green-text` | `#047E5E` | Sea Green as text (5.1:1 on white) |
| `--marigold-text` | `#8C6A26` | Marigold as text (5.0:1 on white) |
| `--info-text` | `#0F789B` | Cerulean as text and links (5.0:1 on white) |
| `--alert-text` | `#C63B5C` | Raspberry as text: late dates, overdue counts (5.0:1 on white) |
| `--lost` | `#7D939B` | the Lost stage |

### Stage and status colors

| Stage | Color | Tint, for column headings and chips |
|---|---|---|
| New | Sea Green | `#D2F7ED` |
| Qualified | Marigold | `#FFF0D0` |
| Proposal | Coral | `#FDE3DA` |
| Negotiation | Cerulean | `#D3E9F1` |
| Won | Midnight | `#D0DCE0` |
| Lost | `--lost` grey | `#E3E9EB` |

This follows concern 1. Statuses are Lead (Marigold), Qualified (Cerulean) and Customer (Sea Green).

- Stage and status chips are a light tint of their color (about 20%), with Midnight text and a solid dot. The name always carries the meaning, and the color only helps.
- Late and Overdue chips are solid `--alert-strong` with white text, so they stand out.
- A stage color is never a border on one edge of a card.

### Type

| Use | Font | Size and weight |
|---|---|---|
| Page titles | Instrument Sans | 28px, 600 |
| Panel and section titles | Instrument Sans | 16px, 600 |
| Body and table text | Instrument Sans | 14px, 400, line height 1.5 |
| Labels and column headings | Instrument Sans | 12px, 500, `--ink-muted` |
| Headline figures | JetBrains Mono | 30px, 500 |
| The pipeline's board figures | JetBrains Mono | 20px, 500 |
| A card's value and a column's total | JetBrains Mono | 15px, 600 |
| Other money, counts, percentages and dates in tables, cards and charts | JetBrains Mono | 12 to 13px, tabular figures |
| A single accent line, such as the dashboard's date line | Instrument Serif | 20px, italic |

### Shapes and spacing

- Panels have 16px rounded corners and no outline, and sit on the page background. Cards have 12px corners, inputs and buttons 10px, and chips are fully rounded.
- Panels have no shadow. Cards have a very soft one (`0 1px 2px rgba(7, 59, 76, 0.08)`), and a dragged card has a stronger one.
- Spacing is on a 4px grid. Panels have 24px of padding, with 24px gaps between them.
- Gradients are used at most once, if a mockup earns it. There are no lines on one edge of a panel and no single line across the top of the page.

### Charts

- **Revenue won:** Sea Green bars with 6px rounded tops. This month's bar is striped and marked "So far". Only the best month carries its value on top.
- **Deals won:** a Cerulean line, 2px, with a dot on each month, ringed in white. The line to this month is dashed, and its dot is hollow, because the month isn't over. On the narrow chart, months are single letters.
- Gridlines are horizontal only, in `--line`. Axis labels are 11 to 12px in `--ink-muted`.
- Money on axes is shortened but always has its currency: $120K, $1.2M. Tooltips and labels show the exact amount: $121,450.
- Hovering over a month, a funnel band or a band segment shows its exact figures in a Midnight tooltip.
- **Sales funnel:** a centred funnel of five bands, New to Won, with a small gap between them.
  - Each band narrows from its own stage's value at the top to the next stage's at the bottom. Won is a straight-sided block at the foot.
  - The value is written inside each band, in Midnight on Sea Green, Marigold and Coral, and in white on Negotiation (`#1080A6`) and Won (Midnight).
  - The stage's dot, name and deal count sit on the left. The share of the stage before ("88%, of New") sits on the right.
- The open pipeline band uses the stage colors with a 2px white gap between segments, and its legend names each one.

### Motion

Moves take 150 to 200ms and ease out: cards settle into place, dialogs fade and scale in slightly. Figures change straight away, with no counting animation. All motion is switched off for anyone who has asked their computer for reduced motion.

### Words

- Plain business English, with short labels and no exclamation marks.
- Buttons: Add deal, Log activity, Save, Cancel, Edit, Delete, Show more, Clear search.
- Money is always shown with its currency, in whole dollars: $12,500. Percentages are written like 75%.
- Dates: Dec 1, 2026. Times: Dec 1, 2026 at 3:20 PM. Follow-ups: Due today, Due tomorrow, Due in 3 days, 1 day overdue, 2 days overdue.
- Stage and status names are capitalized on chips and column headings, and lowercase in sentences ("Maya Chen is now a customer").
- Error messages say what happened and what to do: "Couldn't save the deal. Check that Accountable is still running, then try again."

## Mockups

`docs/mockups/` holds four mockups of the dashboard and the pipeline, each with a Playwright screenshot beside it. They share one set of sample data, in `shared.js`, so their figures match.

| Mockup | What it tried |
|---|---|
| `1-midnight-rail` | A Midnight rail on the left and a calm, even grid. The funnel is horizontal bars, and the board's columns sit on a grey tint. |
| `2-flow` | A white top bar and figures straight on the page. The funnel is a full-width hero flowing left to right. The board has tinted column headings and roomier cards with a probability bar. |
| `3-desk` | A Midnight top band, the day's follow-ups in a column on the left, solid brand-colored tiles, a classic centred funnel, and a dense board. |
| `4-chosen-design` | The chosen design, below. |

## Chosen design

The project owner chose `docs/mockups/4-chosen-design.html`, which combines three of the mockups:

- **Mockup 1 as the base:** the Midnight rail, and the dashboard's layout and panels.
- **Mockup 2's pipeline:** the board's figures beside the title, column headings in tinted blocks with a + button, columns straight on the page, and roomier cards with a probability bar. Its centred white message is used across the app.
- **Mockup 3's sales funnel:** the centred funnel, in place of mockup 1's horizontal bars.

What each part brings:

- **The rail** keeps the five sections in view at all times, with room to grow when Accountable becomes a Business OS with more sections.
- **The funnel** reads as a funnel at a glance, and shows how much value each stage carries on to the next.
- **The pipeline's cards** show each deal's chance of closing without anyone reading a number. The tinted headings link each column to its stage color without taking it over.

Changes made while combining them:

- **Funnel color:** the funnel's Negotiation band uses the darker Cerulean (`#1080A6`), because it carries white text (concern 3).
- **Late chip:** it sits beside the value, not the date, so the close date stays on one line in a narrow column.
- **Buttons:** the pipeline's buttons use the app's 10px corners in place of mockup 2's pills, and its cards use the app's 12px corners.
- **Legend:** the open pipeline legend is an even two-by-two grid with the values lined up.
- **Narrow screens:** the rail shrinks to its icons below 1360px, so the six columns keep their width beside it (SH3).

Where this file and the mockup differ, this file wins, and the mockup gets corrected.

## Commands and first run

| Command | What it does |
|---|---|
| `npm run dev` | `scripts/dev.mjs`: runs `npm install` if `node_modules` is missing and `uv sync`, then starts uvicorn and Vite together. It opens the browser at the dashboard once both answer, and stops both on Ctrl+C. |
| `npm test` | `scripts/test.mjs`: the frontend's type check, then Vitest, then pytest, then Playwright. Each part runs even if an earlier one fails, a summary says which passed, and it fails if any test fails. |
| `npm run seed` | Resets the database to the sample data after asking. Takes `-- --yes` and `-- --large`. |

`docs/STATUS.md` explains how to install Node and uv, how to run the app, and that copying `data/accountable.db` is the backup.

## Security

- The backend listens on 127.0.0.1 only, so nothing else on the network can reach the data. It also answers only requests addressed to `127.0.0.1` or `localhost`, so a web page open in the same browser can't reach it by pointing a domain of its own at 127.0.0.1 (DNS rebinding).
- SQLAlchemy Core binds every value, and there's no raw SQL. Pydantic checks every request.
- React escapes all text. Website links open only if they start with `http://` or `https://`, with `rel="noopener noreferrer"`.
- There are no secrets in the MVP. `.env` stays git-ignored for later.

## Testing

The tests use their own database, in a temporary folder, chosen through `ACCOUNTABLE_DB`. The end-to-end tests start their own servers on other ports (8001 and 5174), so they never touch your data and can run while `npm run dev` is running. Playwright uses the installed Chrome (`channel: "chrome"`).

- **Backend unit tests (pytest):**
  - every stage rule, including entries, customers, furthest stage, close dates and probabilities;
  - positions and renumbering;
  - delete unlinking, cascades and delete-impact counts;
  - each timeline query;
  - search, sort, filter and paging for each table;
  - every dashboard figure, against hand-worked data;
  - validation;
  - that the sample data keeps its promises (SD2 to SD5), and that the database survives a restart.
- **Frontend unit tests (Vitest):** formatting of money, dates and follow-ups; expected revenue and its rounding; the instant updates for a move; the pager's figures; the delete dialog's wording; and form checks.
- **End-to-end tests (Playwright), one group for each success criterion:**
  1. The app opens on the dashboard with sample data on every screen.
  2. Add, search, sort, page, edit and delete on each table. Every change survives a refresh and a restart. A new deal needs a name, an organization and a value. The delete dialog's wording is right and linked records stay unlinked. Seeding again brings back the sample data.
  3. The status filter works, and record pages show their links.
  4. Dragging between and within columns persists after a refresh. Probability and totals change at once. A deal added in a column takes its stage. Late chips show. Won and Lost hold only the last 30 days.
  5. Activities and follow-ups appear in the right timelines, newest first. Stage entries appear. Follow-ups show on the dashboard and can be ticked done.
  6. Dashboard figures match the API. A win counts this month, gets today's date and makes its main contact a customer.
  7. A screenshot of each screen, compared by eye with the chosen mockup.
  8. With `--large` data, each screen shows within a second, and a drag, an edit and an add show before the server replies.
  9. No console errors or warnings on any screen. The rest of criterion 9 is you using it end to end by hand before it's called done.
