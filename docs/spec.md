# Spec: Accountable

This file sums up Accountable as it is today: the problem it solves, what it is and the terms the rest of the spec uses. The detail lives in one file per area in `docs/specs/`, listed under [Areas](#areas). Each holds what its area does (requirements) and how it's built (design). Together, this file and the area files are the spec, the authority on the product. When the code and the spec disagree, one of them is wrong: fix the code, or, if the behavior was meant to change, update the spec. Every change that adds or alters behavior updates the area files it affects on its own branch, and this file too if the summary or the index changes, so the spec always describes the whole product. The chosen look is `docs/mockups/4-chosen-design.html`, described under [Chosen design](specs/visual-design.md#chosen-design). Dark mode keeps that layout, with the colors under [Dark mode](specs/visual-design.md#dark-mode).

## The problem

A small business keeps track of its customers and sales in spreadsheets, inboxes and people's heads. Nobody can see at a glance which companies we deal with, who our contacts are, what's in the sales pipeline, what happened last with a customer or what needs doing next.

## What Accountable is

Accountable is a business management system: a sales CRM that will grow into a full Business OS, including ERP. Today it's a complete sales CRM for a small team, who share one Accountable on the web and each sign in to it. Think of it as a private Salesforce that does the everyday CRM essentials really well. It feels sharp, modern and professional, and is a pleasure to use.

### Who uses it

- A small sales team at a small B2B software company that sells subscriptions and setup projects to businesses in several industries. Each of them signs in to the same Accountable in their browser and works on the same organizations, contacts and deals every day.
- One of them runs it: they deploy it to Render and add the others in Supabase's dashboard. Nobody signs themselves up.
- Supabase holds the data and the sign-ins, and Render runs the app. No other systems are involved.

### Five sections

- **Dashboard,** the landing page: how sales are going at a glance. Revenue and deals won month by month, the open pipeline and its expected revenue, a sales funnel, follow-ups that are upcoming or overdue, and recent activity (DB1 to DB8).
- **Organizations:** the companies we do business with. Each one's page shows its contacts, its deals and a timeline of everything that has happened with them (RP1).
- **Contacts:** the people we deal with, including leads and customers, with a filter by status (TB6, RP2).
- **Deals:** the potential sales, with each one's stage, value and close date. A deal still open after its close date stands out (TB7, RP3).
- **Pipeline:** the deals as cards on a board, one column per stage, moved by dragging (PL1 to PL8).

A top bar sits above every section. Its search box finds any organization, contact or deal by name, and the menu under your initials holds the theme, light, dark or system, and Sign out (SH7 to SH10).

### Four kinds of record

- **Organization:** a company we do business with. It has many contacts and many deals.
- **Contact:** a person we deal with, with a status of Lead, Qualified or Customer. A lead is a contact with the Lead status, so there's no separate list of leads. A contact needn't belong to an organization, for freelancers and early leads.
- **Deal:** a potential sale, with an organization, a main contact who is one of that organization's contacts, a stage, a value in US dollars, a probability of close and a close date.
- **Activity:** something that happened, or needs to happen, with a contact or deal: a note, call or email, with an optional follow-up date.

Each of them records who added it and who last changed it, and shows who added it (PE2, PE3). The fields of each are under [Adding and editing](specs/records.md#adding-and-editing) and [Data model](specs/data.md#data-model).

### Ground rules

- The team uses it on the web, at its onrender.com address. Everyone signs in with an email and password, and signed out, nothing shows but the sign-in screen (SI1 to SI6, RN7 to RN11).
- For building it, it also runs on one computer with one documented command that works on Mac, Linux and Windows. That copy keeps its own data, signs in with a stand-in and needs no internet connection (RN1, RN5, RN6).
- Every change is kept: it's still there after a browser refresh and after a restart (RN3).
- One documented command resets the local data to the sample data, to start again from scratch (RN4). The shared data on Supabase has no such command.
- It stays fast after a year of daily use, with a few thousand of each kind of record (PF1 to PF3).
- The look follows Accountable's brand guidelines (the brand skill), which take priority over any general design guidance (QA4).

### Not in Accountable yet

These apply throughout. None of them is built, and none should be added without a change that asks for it.

- Roles and permissions. Everyone who signs in can do everything.
- A sign-up page, signing in with Google or a magic link, or resetting a password.
- A history of changes. Each record keeps only who added it and who last changed it.
- Seeing other people's changes live. They show the next time a screen fetches its data (concern 22).
- Moving the data in a local database to Supabase.
- A layout for phones.
- AI features.
- Email, calendar or phone integrations.
- Currencies other than US dollars.
- Reports beyond the dashboard.
- Tags or custom fields.
- Changing the pipeline stages.
- Importing or exporting data.

## Terms

| Term | Meaning |
|---|---|
| Today | The date in the backend's time zone: on Render, the team's, set in `render.yaml`; on your own computer, the computer's (concern 23) |
| Person | Someone who can sign in: a user added in Supabase's dashboard, or a stand-in in local mode. Their name is the display name in their user metadata, or their email without one (PE1). |
| The built app | The frontend, built and served by FastAPI along with the API, with its data in Postgres on Supabase and Supabase's sign-in. Render runs it, and so does `npm start` on your own computer (RN7, RN9). |
| Local mode | Accountable as `npm run dev` and the tests run it: SQLite in `data/` and the stand-in sign-in, reachable only from this computer. It never touches Supabase (RN1). |
| Stand-in sign-in | Local mode's sign-in, which checks no password (SI6) |
| Open deal | A deal at New, Qualified, Proposal or Negotiation |
| Closed deal | A deal at Won or Lost |
| Late deal | An open deal whose close date is before today. A deal due today isn't late. |
| Open pipeline | The total value of the open deals |
| Expected revenue | For each open deal, value times probability, rounded to the nearest dollar (halves round up), then added up |
| Month won | The calendar month of a Won deal's close date. A win counts toward the month it was won. |
| Last 12 months | This calendar month and the 11 before it |
| Last 30 days | Today and the 29 days before it |
| Overdue follow-up | Not done, with a follow-up date before today |
| Upcoming follow-up | Not done, with a follow-up date from today to 7 days from today |
| Lead | A contact with the Lead status |
| Furthest stage | The furthest stage a deal has reached, in the order New, Qualified, Proposal, Negotiation, Won. Lost isn't a step in this order. |
| Automatic entry | A timeline entry Accountable writes itself: a stage change, or a contact becoming a customer |

## Areas

Area files put their requirements, with their IDs (such as PL4), under Requirements, and how the area is built under Design. The backend rules, the frontend and the screens are split by area too, each under those headings in its area's file. The list under [Not in Accountable yet](#not-in-accountable-yet) applies throughout.

| File | What it holds |
|---|---|
| [concerns.md](specs/concerns.md) | The concerns, numbered 1 to 29, which the other files cite by number (as in "concern 3"), and the smaller rules |
| [shell.md](specs/shell.md) | The app shell (SH1 to SH10): navigation, addresses, screen widths, errors, the theme, and the top bar with its search and menu. Also how the theme switches, the rail and messages. |
| [people.md](specs/people.md) | Signing in (SI1 to SI6) and who added and changed each record (PE1 to PE3). Also the mode, the token check, the stand-in sign-in, the session in the frontend and the sign-in screen. |
| [records.md](specs/records.md) | Organizations, contacts and deals: their tables (TB1 to TB8), adding and editing (FM1 to FM10), deleting (DE1 to DE4) and record pages (RP1 to RP5). Also the rules for a deal's organization and main contact, and for deleting, and the tables, forms and record pages in the frontend and on screen. |
| [activities.md](specs/activities.md) | Activities and timelines (AC1 to AC6), and their backend rule |
| [pipeline.md](specs/pipeline.md) | Stage changes (ST1 to ST7) and the pipeline board (PL1 to PL8). Also the stage change, position and expected revenue rules, and the board in the frontend and on screen. |
| [dashboard.md](specs/dashboard.md) | The dashboard (DB1 to DB8) and its layout |
| [running.md](specs/running.md) | The sample data (SD1 to SD8), running and keeping data (RN1 to RN6), and the built app and Render (RN7 to RN11). Also the commands, `render.yaml` and how the built frontend is served. |
| [quality.md](specs/quality.md) | Speed (PF1 to PF3) and quality (QA1 to QA4), across every screen |
| [architecture.md](specs/architecture.md) | The architecture in local mode and the built app, the repo layout, the libraries and what the frontend shares across screens: data, errors, formatting and no StrictMode |
| [data.md](specs/data.md) | The data model on SQLite and Postgres, and the API |
| [security.md](specs/security.md) | Security: sign-in, the token check, the stand-in, hosts and secrets |
| [visual-design.md](specs/visual-design.md) | Color tokens, stage and status colors, dark mode, type, shapes and spacing, charts, motion and words. Also the mockups and the chosen design. |
| [checks.md](specs/checks.md) | The checks, hooks, subagents and CI, and the tests |
