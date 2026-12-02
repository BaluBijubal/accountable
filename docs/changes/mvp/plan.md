# Plan: building the Accountable MVP

This plan builds what `intent.md`, beside it in `docs/changes/mvp/`, asks for, as `docs/spec.md` specifies it, on the `mvp` branch. It uses the spec's requirement IDs (TB4, PL3 and so on). The look to match is `docs/mockups/4-chosen-design.html`. If this plan and the spec disagree, the spec wins and this plan gets corrected.

There's no application code yet, so almost every file below is new.

## Files that change

### Changed

| File | Change |
|---|---|
| `docs/STATUS.md` | Updated at the end of each phase. By the end it explains how to install Node and uv, run the app, run the tests, reset the data and back it up. |
| `AGENTS.md` | Added after the build, with `scripts/test.mjs`: a Testing section that says what `npm test` runs and to run it before calling any work finished. |
| `.gitignore` | Changed after the review: it now ignores the whole `data/` folder, so a copy of the database left there, such as a backup, can't be committed. It already ignored `*.db` and the `-wal` and `-shm` files, as well as `node_modules/`, `.venv/` and Playwright's output. |

### Left as they are

- `README.md`, the course's own guide.
- `docs/intent.md`, `docs/TECH_STACK.md`, `docs/mockups/`, `course/`, `community_contributions/`, `.claude/` and `.mcp.json`.
- `docs/spec.md`, unless the build finds a mistake in it. The owner is asked before it changes.

### New at the root

| File | What it holds |
|---|---|
| `package.json` | npm workspaces (`frontend`) and `engines.node` `>=24`. The scripts are `dev` (`node scripts/dev.mjs`), `pretest` (`node scripts/dev.mjs --install-only`), `test` (`node scripts/test.mjs`; it was `npm run test --workspace frontend && uv run pytest && playwright test` until a failure in one part was found to hide the others), `seed` (`uv run python -m accountable.seed`) and `types` (`uv run python -m accountable.openapi && npm run types --workspace frontend`), which regenerates the frontend's API types. The dev dependencies are `@playwright/test` and `@axe-core/playwright`. |
| `package-lock.json` | Generated. |
| `.python-version` | `3.12`, so uv installs and uses Python 3.12. |
| `pyproject.toml` | The `accountable` package, built with hatchling from `backend/accountable` and installed editable by `uv sync`. It needs fastapi, uvicorn, sqlalchemy (2.x, Core only) and pydantic (2.x), plus a dev group with pytest and httpx. pytest's `testpaths` is `backend/tests`. |
| `uv.lock` | Generated. |
| `playwright.config.ts` | Tests in `e2e/`, the installed Chrome (`channel: "chrome"`), one worker and a 1520×1000 viewport. It starts two servers: the backend on 8001 and Vite on 5174, both using a fresh database in the system temp folder. |
| `scripts/dev.mjs` | `npm run dev`. See Phase 1. |
| `scripts/test.mjs` | `npm test`, added after the build. It runs the frontend's type check, Vitest, pytest and Playwright in turn, runs each even if an earlier one fails, prints a summary of which passed, and exits with 1 if any failed. |

### New in `backend/accountable/`

| File | What it holds |
|---|---|
| `__init__.py` | Empty. |
| `config.py` | The database path: `ACCOUNTABLE_DB`, or else `<repo>/data/accountable.db`. It creates the folder if it's missing. |
| `clock.py` | `now()` and `today()`. This is the only place the backend reads the clock, so tests can fix it, and a deployed version can switch to the user's time zone in one place. |
| `db.py` | The four tables, their indexes and constraints, and the engine. Every connection switches on foreign keys, WAL mode and a 5-second busy timeout. `create_tables()` reports whether the database was new. It's the only file with settings that apply only to SQLite. |
| `stages.py` | The stage order, the open stages, each stage's usual probability, and the statuses, types and kinds. |
| `schemas.py` | Pydantic models for each record: create, update (every field optional) and read. Also the page wrapper. |
| `rules.py` | Stage changes, positions, expected revenue, late deals and the furthest stage (spec, Backend rules). |
| `listing.py` | Search, sort and paging, shared by the three tables. |
| `timeline.py` | The three timeline queries. |
| `pipeline.py` | The board: its columns, cards and figures. |
| `dashboard.py` | Every dashboard figure. |
| `seed.py` | The sample data, `--large`, the reset prompt, and the command line (`python -m accountable.seed`). |
| `sample_names.py` | Made-up organization names, people's names, industries and deal names. |
| `app.py` | `create_app(db_path)` and the module-level `app` for uvicorn. It mounts the routers under `/api` and handles errors. On startup it creates the tables and seeds a new database. |
| `openapi.py` | Writes the API's OpenAPI description to `frontend/openapi.json`, without starting a server. The frontend's types are generated from it. |
| `routers/__init__.py`, `routers/health.py`, `routers/organizations.py`, `routers/contacts.py`, `routers/deals.py`, `routers/activities.py`, `routers/pipeline.py`, `routers/dashboard.py` | Thin HTTP layers over the modules above. |

### New in `backend/tests/`

`conftest.py` holds the shared setup:

- a fresh database file per test, set through `ACCOUNTABLE_DB`,
- a `TestClient`,
- a clock fixed at Tuesday, Dec 1, 2026, 10:00 AM,
- small helpers such as `make_org`, `make_contact`, `make_deal` and `log_activity`.

The test files are listed under [Proof](#proof).

### New in `frontend/`

| File | What it holds |
|---|---|
| `package.json` | Its scripts are `dev` (vite), `test` (`tsc --noEmit && vitest run`), `build` and `types` (`openapi-typescript openapi.json -o src/api/schema.d.ts`). Its dependencies are in the table below. |
| `openapi.json` | Generated by `npm run types` and committed, so the frontend builds without the backend running. |
| `index.html`, `public/favicon.svg` | The page, titled "Accountable", and the Accountable mark from the mockup. |
| `vite.config.ts` | The React plugin. `/api` is proxied to `http://127.0.0.1:${ACCOUNTABLE_API_PORT ?? 8000}`, by both `vite` and `vite preview`. Vitest uses jsdom, the setup file and `TZ=America/Los_Angeles`. |
| `tsconfig.json` | Strict mode. |
| `src/main.tsx` | Loads the fonts, `tokens.css` and `global.css`, then sets up the query client, the router and the message area. |
| `src/App.tsx` | The routes in SH2, inside the shell. |
| `src/styles/tokens.css`, `src/styles/global.css` | Every token from the spec's Visual design as a CSS custom property, plus the base type and focus ring. |
| `src/api/client.ts` | The `fetch` wrapper. An error reply becomes `ApiError`, which carries field messages. A connection failure becomes `BackendDownError`. |
| `src/api/schema.d.ts` | Generated by `npm run types` from `openapi.json`. It's never edited by hand. |
| `src/api/types.ts` | Short names for the generated types, such as `Deal` and `PipelineColumn`. No API type is written by hand. |
| `src/api/mutations.ts` | The shared pattern for instant updates (see Phase 4). |
| `src/api/organizations.ts`, `contacts.ts`, `deals.ts`, `activities.ts`, `timeline.ts`, `pipeline.ts`, `dashboard.ts` | Query and mutation hooks for each part of the API. |
| `src/lib/format.ts` | Money, short money, dates, times, follow-up labels, percentages and plurals. Also `today()`, the only place the frontend reads the date. |
| `src/lib/stages.ts` | Stages, probabilities, colors, tints and status colors. |
| `src/lib/deals.ts` | `expectedRevenue()`, `isLate()`, `applyMove()` and the column and board figures. |
| `src/lib/deleteText.ts` | The delete dialog's wording (DE1). |
| `src/lib/pager.ts` | The pager's "26–50 of 2,340" and its page numbers. |
| `src/lib/schemas.ts` | The Zod schemas for the four forms. |
| `src/lib/useTableParams.ts` | Keeps search, sort, direction, page and status in the address. |
| `src/lib/useBackendStatus.ts` | Shows and hides the "Accountable has stopped" notice (SH5). |
| `src/components/` | `Shell`, `PageHeader`, `Panel`, `Button`, `IconButton`, `Chip`, `Tooltip`, `DataTable`, `Pager`, `SearchBox`, `StatusFilter`, `Dialog`, `FormDialog`, `ConfirmDelete`, `Picker`, `Timeline`, `EmptyState`, `RecordMissing` and `BackendDown`. Each one that has styles keeps a `.module.css` beside it. |
| `src/forms/` | `OrganizationForm`, `ContactForm`, `DealForm` and `ActivityForm`. |
| `src/screens/` | `Dashboard/` (`Dashboard`, `HeadlinePanels`, `PipelineBand`, `RevenueChart`, `DealsWonChart`, `Funnel`, `ChartTooltip`, `FollowUps`, `RecentActivity`), `Organizations`, `OrganizationPage`, `Contacts`, `ContactPage`, `Deals`, `DealPage`, `Pipeline/` (`Pipeline`, `Column`, `DealCard`) and `PageNotFound`. |
| `src/test/setup.ts` | Testing Library's matchers. |
| `*.test.ts`, `*.test.tsx` | Vitest tests beside the code they test, listed under Proof. |

The frontend's dependencies:

| Need | Packages |
|---|---|
| Routing | `react`, `react-dom`, `react-router` |
| Server data | `@tanstack/react-query` |
| Tables | `@tanstack/react-table` |
| Charts | `recharts` |
| Drag and drop | `@dnd-kit/core`, `@dnd-kit/sortable`, `@dnd-kit/utilities` |
| Forms | `react-hook-form`, `zod`, `@hookform/resolvers` |
| Dialogs, popovers and tooltips | `radix-ui` |
| Pickers | `cmdk` |
| Messages | `sonner` |
| Dates and icons | `date-fns`, `lucide-react` |
| Fonts | `@fontsource/instrument-sans`, `@fontsource/instrument-serif`, `@fontsource/jetbrains-mono` |
| Build and test | `vite`, `@vitejs/plugin-react`, `typescript`, `openapi-typescript`, `vitest`, `jsdom`, `@testing-library/react`, `@testing-library/user-event`, `@testing-library/jest-dom`, `@types/react`, `@types/react-dom` |

`@tanstack/react-virtual` is added only if the Phase 6 measurement shows it's needed.

### New in `e2e/`

| File | What it holds |
|---|---|
| `fixtures.ts` | Playwright's `test`, extended so that every test fails on a console error or warning, or on any request that leaves the computer. |
| `helpers.ts` | `reseed({ large })`, which runs the seed command with `--yes` against the test database. Also `uniqueName()`, API helpers, `delayApi()`, and `secondBackend()`, which starts another backend on port 8002 on the same database file. |
| `01-start.spec.ts` to `09-console.spec.ts` | One file for each success criterion, listed under Proof. |

## Order of work

Eight phases. Each phase ends at a checkpoint: its tests pass, the screens it touched have been looked at in Chrome, and `docs/STATUS.md` says what's done. Don't start a phase until the one before it has reached its checkpoint.

### Phase 1: The skeleton and the one command

1. Create the root `package.json`, `.python-version` and `pyproject.toml`. Run `npm install` and `uv sync`.
2. Backend: in `app.py`, add `GET /api/health`, which returns `{"status": "ok", "app": "accountable"}`.
3. Frontend: a Vite + React + TypeScript app.
   - Fonts and `tokens.css` as in the spec.
   - The shell from mockup 4. The 216px Midnight rail has the mark and five sections. The current section is a Sea Green pill. Below 1360px wide, the rail shrinks to its icons and shows the section names as tooltips (SH3).
   - Five routes that only show their titles for now, plus Page not found (SH4).
4. `scripts/dev.mjs`, using only Node's built-in modules, because it runs before `npm install`:
   - If Node is older than 24 or `uv` can't be found, it says what to install, points to `docs/STATUS.md` and stops.
   - It runs `npm install` if `node_modules` is missing, and `uv sync` every time, which is quick when nothing has changed. With `--install-only` it stops there. That's what `pretest` uses.
   - If `http://127.0.0.1:8000/api/health` already answers as Accountable, the app is already running, so it just opens the browser. If port 8000 or 5173 is in use by something else, it says which port is in use and stops.
   - It starts `uv run uvicorn accountable.app:app --host 127.0.0.1 --port 8000` and `npm run dev --workspace frontend -- --port 5173 --strictPort`, with their output marked `[api]` and `[web]`.
   - It waits up to 60 seconds for both to answer. Then it opens `http://localhost:5173` with the system's own command (`start` on Windows, `open` on Mac, `xdg-open` on Linux) and prints the address.
   - On Ctrl+C, or if either server stops, it stops the other one too. Windows uses `taskkill /pid <pid> /T /F`. Mac and Linux kill the process group.
5. Tests: one Vitest test, `test_health.py`, and a Playwright smoke test. The smoke test checks that the app opens on the Dashboard and that the rail reaches all five sections. `npm test` runs all three.

**Checkpoint:**

- On a fresh clone, `npm run dev` installs everything and opens the shell in Chrome.
- After Ctrl+C, nothing is still listening on 8000 or 5173.
- `npm test` passes.

### Phase 2: The database, the rules and the sample data

1. `config.py`, `clock.py` and `db.py`. The tables are as in the spec's Data model, and the database itself enforces these rules:
   - CHECK constraints on stage, status, type and kind values. A value must be 0 or more, and a probability 0 to 100. Exactly one of `contact_id` and `deal_id` is set.
   - Foreign keys:
     - `contacts.organization_id`, `deals.organization_id` and `deals.contact_id` are `ON DELETE SET NULL`.
     - `activities.contact_id` and `activities.deal_id` are `ON DELETE CASCADE`.
   - The indexes listed in the spec.
   - Every query is written with SQLAlchemy Core expressions that also run on Postgres, with no SQLite date functions such as `strftime`. The connection settings are the only SQLite-specific code, and they stay in `db.py`.
2. `stages.py` and `rules.py`:
   - `change_stage(conn, deal, new_stage, probability=None, close_date=None)` applies ST1 to ST4 and ST7. It returns what changed: the old and new stage, the probability, whether the close date was set, and which contact became a customer.
   - `new_deal_effects()` applies ST5. The furthest stage starts at the deal's stage, or at New for a deal added straight into Lost.
   - `position_after(conn, stage, after_id)`, `position_top(conn, stage)` and `renumber(conn, stage)`, as in the spec. The neighbours are found among every deal at that stage, including old won and lost deals that aren't on the board, so the order stays right.
   - `expected_revenue(value, probability)` is `(value * probability + 50) // 100`. `is_late(deal, today)` is true for an open deal whose close date is before today.
3. On startup, `create_tables()` runs. If the database file is new, it's seeded at the normal size. An existing database that's empty stays empty (DB8).
4. `seed.py`:
   - **Repeatable:** it uses `random.Random(today.isoformat())`, and every date is relative to today (SD6).
   - **A fixed skeleton keeps the promises.** Randomness only picks names, values and days within the skeleton:
     - Wins over the last 12 months rise gently, for example 2, 1, 2, 2, 3, 2, 3, 3, 4, 3, 4, and at least 1 this month. At least 4 are in the last 30 days.
     - About 20 lost deals, at least 3 of them in the last 30 days.
     - About 35 open deals across the four open stages. About 5 are late, and about 8 close in the next three months.
     - Subscriptions are worth $5,000 to $60,000, and setup projects $20,000 to $150,000.
   - **Each deal gets a history:** when it was created, and the stages it passed through with dates. Its stage-change entries, its furthest stage and its close date all follow from that history. When a deal is won, its main contact becomes a customer and gets a became-customer entry dated that day.
   - **About 300 activities.** About 6 follow-ups are overdue and about 8 due in the next 7 days. Some are due later, and some are done.
   - **Positions:** each column starts ordered by close date, numbered 1, 2, 3.
   - **`--large`:** the same generator at a larger size. That's 3,000 organizations, 3,000 contacts, 3,000 deals (about 1,000 of them open) and 6,000 activities. Names are combined from word lists so they stay unique.
   - **Resetting:** one transaction deletes every row, activities first, then inserts the new data. It never deletes the file, because Windows won't delete a file the running app has open.
   - **The prompt:** "This deletes 30 organizations, 92 contacts, 91 deals and 304 activities and loads the sample data. Type yes to continue:". `--yes` skips it. If there's no terminal to ask and no `--yes`, it stops and says to use `npm run seed -- --yes`.
   - **The end:** it prints what it loaded.
5. Tests: `test_db.py`, `test_rules.py`, `test_positions.py`, `test_seed.py` and `test_persistence.py`.

**Checkpoint:**

- pytest passes.
- With `data/accountable.db` deleted, `npm run dev` creates the database and fills it with the sample data.
- `npm run seed` asks first, then resets the data while the app is running.

### Phase 3: The API

Every endpoint in the spec's API table, plus the industries list (see [Calls this plan makes](#calls-this-plan-makes)).

1. **Errors:**
   - A missing record is 404, `{"detail": "Deal not found"}`.
   - A failed check is 422, `{"detail": [{"field": "value", "message": "Enter a value"}]}`. A handler turns Pydantic's errors into this shape, with the same plain-English messages as the frontend's Zod schemas.
   - A broken rule, such as a won deal closing after today, uses the same 422 shape.
2. **Tables:**
   - Each one returns `{items, total, page, page_size}` with a page size of 25. A page past the end returns the last page and its number.
   - Search, sort and paging follow TB2 to TB4 and the spec's "Calls made". Sorting has these rules:
     - Blanks sort last in both directions.
     - Names sort without regard to case.
     - Stage sorts in pipeline order, and status sorts Lead, Qualified, Customer.
     - `id` breaks ties, so the pages are stable.
   - Search uses SQLAlchemy's `ilike()`, which becomes `ILIKE` on Postgres. It escapes `%` and `_`, so they match literally.
   - Organization rows include their number of contacts, number of open deals and open value. Contact rows include their organization. Deal rows include the organization, the main contact, `expected` and `is_late`.
   - Contacts also return `status_counts`: the count for All and for each status, for the current search, ignoring the status filter.
3. **Records:**
   - An organization comes with `open_count`, `open_value`, `won_value` (all time), its contacts and its deals.
   - A contact comes with its organization and the deals where they're the main contact.
   - A deal comes with its organization, its main contact, `expected` and `is_late`.
4. **Deal rules at the API:**
   - On create, the name, organization and value are required. The deal goes to the top of its column, and ST5 applies.
   - On edit, a stage change applies the stage rules and puts the deal at the top of its new column.
   - Changing the organization clears the main contact if they aren't at the new one. Setting a main contact from another organization is refused: "Choose a contact at this organization".
   - A deal with no organization can be saved without one (FM5).
   - A won or lost close date after today is refused.
5. **`POST /api/deals/{id}/move`:** takes `{stage, after_id}`. `after_id` must be a deal at that stage, or empty for the top of the column. It returns `{deal, changes}`, so the message can say exactly what changed (PL4). A move within the same column only changes the position: no entry and no change of probability.
6. **Activities:**
   - Logging one needs a description and exactly one of contact and deal. When it happened starts at now.
   - Done needs a follow-up date. Clearing the follow-up date clears Done.
   - Editing an automatic entry keeps its kind, so it keeps its icon.
7. **Timelines:** each returns `{items, has_more}`, 50 at a time from `offset`, newest first by `occurred_at` and then by `id`. Each item names the record it was logged on (`{kind, id, name}`), so the page can show "on Brightwater annual subscription" or "with Maya Chen".
8. **Delete impact:**
   - An organization returns `{contacts, deals}`.
   - A contact returns `{deals, activities}`.
   - A deal returns `{activities}`.
9. **`GET /api/pipeline`:**

   ```
   {board: {count, value, expected},
    columns: [{stage, count, value, expected | null, cards: [
      {id, name, organization: {id, name} | null, value, probability, close_date, is_late}]}]}
   ```

   The Won and Lost columns hold only close dates from 29 days ago to today, and their `expected` is null.
10. **`GET /api/dashboard`:**

    ```
    {open: {count, value, expected, by_stage: [{stage, count, value}]},
     won_this_month, won_last_month, won_12_months: {count, revenue},
     months: [{month: "2026-01", revenue, deals}]    12 of them, oldest first, empty months at 0
     funnel: [{stage, count, value, share}]           New to Won; share is null for New
     follow_ups: {overdue: [...], upcoming: [...]}    each {id, description, follow_up_date, record}
     recent: [...]}                                   the 10 latest entries up to now
    ```

    The funnel counts deals created in the last 12 months whose furthest stage is at least that stage. `share` is the whole percentage of the value of the stage before.

    Months are grouped by date ranges, from the first of each month to the first of the next, not with SQLite's date functions, so the same query runs on Postgres.
11. **The API's description:** `openapi.py` writes `frontend/openapi.json`. Pydantic models get clear names, such as `Deal` and `PipelineColumn`, because the frontend's types take their names. After any change to the API, run `npm run types`. `test_openapi.py` fails until you do.
12. Tests: `test_listing.py`, `test_deletes.py`, `test_activities.py`, `test_timelines.py`, `test_pipeline.py`, `test_dashboard.py`, `test_validation.py` and `test_openapi.py`.

**Checkpoint:** pytest passes, FastAPI's `/docs` page lists every endpoint, and `npm run types` writes `frontend/openapi.json`.

### Phase 4: Frontend foundations

1. **API types and client:**
   - `npm run types` generates `src/api/schema.d.ts`, and `types.ts` gives its types short names.
   - `client.ts` as in Files that change.
   - When a `BackendDownError` happens, the full-page SH5 notice appears. It says Accountable has stopped and to start it again with `npm run dev`. While it shows, `useBackendStatus` checks `/api/health` every 3 seconds and hides the notice once the backend answers.
2. **Instant updates** (`mutations.ts`), the same for every change:
   - `onMutate` cancels any data being fetched for the queries it changes, saves a copy, and updates the cache.
   - `onError` puts the copy back and shows what went wrong (SH6).
   - `onSettled` marks every query stale with `invalidateQueries()`, but only when no other change is still waiting. Queries on screen fetch again at once, and the rest fetch when they're next shown.
   - Retries are off for changes.
3. **Formatting and rules:** `format.ts`, `stages.ts` and `deals.ts`, with their tests.
   - Dates are read with date-fns `parseISO` and never with `new Date(string)`, which treats a date as UTC midnight and can show the day before.
   - Dates and times are local to the computer. Nothing is stored in UTC.
   - `today()` in `format.ts` is the only place the frontend reads the date, as `clock.py` is on the backend.
4. **Components:**
   - Shell, PageHeader, Panel, Button and Chip.
   - Tooltip.
   - Dialog, and FormDialog, which asks "Discard changes?" if anything was typed (FM9).
   - ConfirmDelete: it fetches the delete impact, then opens with Cancel focused and a Raspberry Delete button (DE1, DE2).
   - Picker: cmdk inside a Radix popover. It searches as you type, and offers Add "Name" (FM7).
   - Messages: Sonner, styled as mockup 4's white pill and centred in the area right of the rail.
   - RecordMissing (SH4).
5. **The four forms** with their Zod schemas (FM1 to FM6, AC1):
   - Value takes whole dollars, and commas are allowed as you type.
   - Dates use the browser's own date and date-time inputs.
   - Industry suggests the industries already in use through a `<datalist>`.
6. Tests: `format.test.ts`, `deals.test.ts`, `deleteText.test.ts`, `pager.test.ts`, `schemas.test.ts`, `DealForm.test.tsx` and `ConfirmDelete.test.tsx`.

**Checkpoint:**

- Vitest passes.
- The rail matches mockup 4 at 1520px wide and shrinks to its icons at 1280px.

### Phase 5: Tables, record pages and timelines

1. **The parts tables share:** `DataTable` (TanStack Table in manual mode), `Pager`, `SearchBox` and `useTableParams`.
   - Search waits 200ms after the last key and goes back to page 1. (Corrected from 300ms in Phase 8: with 300ms, searching took just over the half second PF1 allows.)
   - Rows are 44px high, and numbers are right-aligned in JetBrains Mono.
   - Edit and Delete are icon buttons with their names as tooltips.
2. **The three tables:** Organizations, Contacts (with the status filter and its counts) and Deals. They follow TB1 to TB8: the Late chip, "No organization", the empty states and Clear search.
3. **The record pages:**
   - Each one follows RP1 to RP4: a header with the name, chips and actions, the details and linked records on the left, and the timeline on the right.
   - Add contact and Add deal on an organization's page start with that organization filled in.
   - Deleting from a page goes back to its table (DE3).
4. **The deal page's stage row:** clicking a stage calls `move` with an empty `after_id`.
5. **Timeline:**
   - It follows AC2 to AC6, with Log activity, Edit and Delete on each entry, and Show more.
   - Ticking a follow-up as done shows a message with Undo.
   - Automatic entries have their own icon.
6. **Instant updates in tables:**
   - An edit changes its row at once.
   - A delete removes its row at once.
   - A new record shows at the top of the current page until the table fetches again and puts it in its sorted place.
   - The message after a new record links to it (FM8).
7. End-to-end: `02-tables.spec.ts`, `03-filters-and-links.spec.ts`, and the timeline parts of `05-timelines.spec.ts`.

**Checkpoint:** those tests pass, and every table and record page has been looked at in Chrome.

### Phase 6: Pipeline

This is the riskiest phase, so it starts with a measurement.

1. **Measure first.**
   - Load `npm run seed -- --large`, which puts about 1,000 open cards on the board.
   - Build the six columns with plain cards, using dnd-kit's sortable lists for several containers and `DragOverlay`.
   - Drag cards within and between columns while Chrome's performance panel records. Do it twice: in development, and in a production build (`npm run build --workspace frontend`, then `vite preview`), which is how a deployed Accountable will run.
   - Smooth would be about 16ms a frame. The aim is that no task in the production build takes longer than 50ms, which is where Chrome counts a task as long and people start to notice.
   - If one does, render each column's cards with `@tanstack/react-virtual`, and work out the drop position from the data, not the page.
   - Write down both sets of timings and the decision in `docs/STATUS.md`.
2. **Header and columns:**
   - The board's figures sit beside the title, with Add deal on the right, which adds at New.
   - The six columns have tinted heading blocks and a white + button (PL5, PL6, and Screens).
   - Each column scrolls on its own, and the headings stay in view (PL7).
3. **Cards** follow PL2:
   - the probability bar in the stage's color,
   - the Late chip beside the value, and the close date in Raspberry,
   - "Won Dec 1" or "Lost Nov 28" on closed cards,
   - clicking a card opens its deal.

   Cards are memoized, so a drag only redraws the cards that move.
4. **Dragging:**
   - While a card is over another column, it moves there in the page's own state.
   - On the drop, `after_id` is the card above, or empty at the top.
   - `applyMove()` updates the cache at once, including the probability, the close date and every figure. Then `move` is called.
   - The reply's `changes` make the PL4 message. A failure puts the card back and says so.
   - The dragged card tilts slightly and lifts with a stronger shadow. Its old place fades, and the drop position opens up as a gap.
   - Moves take 150 to 200ms, and none happen for anyone who has asked for reduced motion.
5. **Keyboard:** dnd-kit's keyboard sensor with `sortableKeyboardCoordinates`. Space picks a card up, the arrow keys move it and Space drops it. Screen readers hear each step in plain English (PL8).
6. End-to-end: `04-pipeline.spec.ts`.

**Checkpoint:**

- `04-pipeline` passes.
- With 1,000 cards on the board, a drag in the production build has no task over 50ms.

### Phase 7: Dashboard

1. **The headline panels** (DB1):
   - Open pipeline has its band split by stage, with 2px white gaps between the parts, and the two-by-two legend.
   - Expected revenue.
   - Won this month, with last month beside it.
   - Won in the last 12 months.
2. **Revenue won** (DB2): a Recharts `BarChart` with Sea Green bars and 6px rounded tops.
   - This month's bar is striped with an SVG pattern and marked "So far".
   - Only the best month carries its value.
3. **Deals won** (DB3): a Recharts `LineChart` with a 2px Cerulean line.
   - The line is drawn as two series: solid up to last month, and dashed from last month to this month.
   - This month's dot is hollow.
   - Both charts share one tooltip, which shows the month's revenue won and deals won.
4. **The funnel** (DB4):
   - It uses Recharts' `Funnel`, with `lastShapeType="rectangle"` so Won is a straight-sided block, and a white stroke for the gaps between bands.
   - The values go inside the bands. The dot, name and count go on the left, and the share goes on the right, in rows the same height as the bands.
   - If Recharts can't match mockup 4, draw the five bands as plain SVG paths, the way the mockup's `centredFunnel` does.
5. **Follow-ups** (DB5) and **Recent activity** (DB6), as in Screens:
   - Ticking a follow-up as done shows a message with Undo.
   - With no data, the charts show 12 months at zero and the panels say "No follow-ups due" and "No activity yet" (DB8).
6. End-to-end: `01-start.spec.ts` and `06-dashboard.spec.ts`.

**Checkpoint:** those tests pass, and a screenshot of the dashboard has been compared with mockup 4's.

### Phase 8: Speed, finish and the hand check

1. `08-speed.spec.ts` with the large data. Fix whatever is slow:
   - `EXPLAIN QUERY PLAN` shows queries that miss an index.
   - React's profiler shows screens that redraw too much.
2. `07-screens.spec.ts`: take screenshots of every screen and compare them with mockup 4 by eye. Fix the differences. Where the mockup and the spec differ, the spec wins.
3. `09-console.spec.ts`, then a keyboard pass by hand: every action can be reached with Tab, and the focus ring always shows (QA2).
4. Finish `docs/STATUS.md`: install, run, test, reset and back up.
5. Run `npm test` from a fresh clone.
6. Then the hand check under [Proof](#proof).

**Checkpoint:** `npm test` passes from a fresh clone, and the hand check is done with no console errors.

### Calls this plan makes

The spec doesn't settle these. Each one is a small, easily changed choice the owner can question.

- Errors come back in the shape set out in Phase 3, step 1.
- A page number past the end returns the last page.
- The status filter's counts follow the search but ignore the chosen status.
- An organization's revenue won covers all time.
- **Limits:**
  - Values are capped at $1,000,000,000, so sums stay exact in the browser.
  - Names can be up to 200 characters, and notes and descriptions up to 10,000.
- A website is stored as typed. It's a link only if it starts with `http://` or `https://`.
- `GET /api/organizations/industries` lists the industries already in use, for FM2's suggestions.
- Activity times use the spec's format ("Dec 1, 2026 at 3:20 PM") everywhere. Mockup 4 shows "Today, 3:20 PM", and the spec wins.
- The browser and the backend each read today's date from the same computer's clock. That only holds while they share a computer: see [Risks for later](#risks-for-later-supabase-and-render).
- The end-to-end tests run one at a time. Running them in parallel is an optional step later in the course.

## Risks

They're listed most serious first.

| # | Risk | What we do about it |
|---|---|---|
| 1 | **Dragging with 1,000 cards stutters.** This is the riskiest step. dnd-kit redraws the cards in a column as a card passes over them, React runs slower in development, and windowing a sortable list is awkward because cards out of view can't be drop targets. | Measure before styling, at the start of Phase 6, in development and in a production build. Memoize the cards and use `DragOverlay`. Window the columns only if the production build has a task over 50ms. After that, `08-speed` guards against freezes. |
| 2 | **An instant update gets overwritten.** A fetch started before a second change can land after it, and a card jumps back for a moment. | Cancel the fetches when a change starts. Refetch only when the last waiting change has finished. Put the saved copy back on failure. `deals.test.ts` covers `applyMove()`, and the end-to-end tests delay the server to check it. |
| 3 | **A screen shows old data after a change.** A move affects the board, the deals table, the deal page, three timelines, the contact's status, the organization's figures and the dashboard. Missing one means stale data. | Every change marks every query stale. Only what's on screen fetches again, which is cheap on one computer. `06-dashboard` checks a win shows everywhere. |
| 4 | **Windows processes.** Ctrl+C can leave uvicorn running behind `uv run`, and Vite running behind `npm`, holding the ports. | `dev.mjs` stops the whole process tree with `taskkill /T /F`. It recognizes an Accountable that's already running and says clearly when a port is taken by something else. Phase 1's checkpoint checks the ports are free after Ctrl+C. |
| 5 | **The database is locked during a reset.** Windows won't delete a file that's open, and RN4 resets while the app runs. | Reset by deleting rows in one transaction. WAL mode and a 5-second busy timeout let the running app wait rather than fail. `test_seed.py` resets with another connection open. |
| 6 | **Dates are off by one day.** `new Date("2026-12-01")` is midnight UTC, which is Nov 30 in the Americas. | Use `parseISO` and date-fns everywhere. Nothing is stored in UTC. Vitest runs in `America/Los_Angeles` to catch it. |
| 7 | **The sample data breaks its promises.** Random data might have a month with no win, or no late deals. | The fixed skeleton in Phase 2 sets the counts and dates. Randomness only picks names, values and days. `test_seed.py` checks each promise in SD2 to SD5. |
| 8 | **The charts don't match the mockup.** The striped "So far" bar, the dashed last month and the centred funnel need custom shapes. | Recharts' custom shapes and SVG patterns. The funnel falls back to plain SVG. Phases 7 and 8 compare screenshots. |
| 9 | **Library versions clash.** React 19 has to work with Recharts, dnd-kit, Radix, cmdk, React Hook Form, Zod and its resolver. | Install the current release of each and fix any peer-dependency warning before moving on. The lock files keep what worked. |
| 10 | **The wrong Python.** This computer has only Python 3.15. | `.python-version` makes uv download 3.12 on the first run. That's part of the first run's one-time internet use (concern 9). |
| 11 | **The speed tests measure Vite and not the app.** The development server builds modules on the first visit. | Load each screen once to warm up. Then time the move from clicking the rail to the data showing, which is what a salesperson waits for. |
| 12 | **`localhost` reaches the wrong address.** Node can turn `localhost` into the IPv6 address `::1`, where uvicorn isn't listening. | The proxy and the health checks use `127.0.0.1` for the backend. |
| 13 | **Searches behave oddly.** SQLite's `LIKE` ignores case only for A to Z, and treats `%` and `_` as wildcards. | Search uses `ilike()` and escapes `%` and `_`. On SQLite, accented letters still match their own case only. The sample names don't use them, Postgres handles them, and this is noted in `docs/STATUS.md`. |
| 14 | **Tests fail around midnight.** "Today" changes in the middle of a run. | pytest fixes the clock. The end-to-end tests work out their expected figures from the API at the time, not from a fixed date. |
| 15 | **Positions run out of precision.** Repeated drops into the same gap halve it each time. | Renumber the column when two positions get closer than 0.000001. `test_positions.py` forces this. |

### Risks for later: Supabase and Render

The tech stack says Supabase will provide sign-in and the database (Postgres), and the app will be deployed to Render. These risks don't affect the MVP, but the plan keeps them small now.

| Risk | What the plan does now | What's left for later |
|---|---|---|
| **"Today" is wrong once deployed.** The MVP reads the date and time from the computer it runs on. Render's servers run on UTC, so for a user in the US, the evening would count as the next day. Follow-ups would turn overdue early, and a late-evening win could count in the wrong month. | Only `clock.py` reads the clock on the backend, and only `today()` in `format.ts` on the frontend. | Send the browser's time zone with each request and have `clock.py` use it. Store times with their zone, as Postgres's `timestamptz` does. That needs a migration of the times already stored. |
| **Queries only SQLite understands.** They'd have to be rewritten for Postgres. | Every query uses SQLAlchemy Core expressions that run on both. Months are grouped by date ranges, and search uses `ilike()`. Positions, constraints, foreign keys and whole-number ids all work on Postgres as they are. Only `db.py` holds SQLite settings. | Point the engine in `db.py` at Supabase, add migrations, and run pytest against Postgres. |
| **The frontend's types fall behind the API.** Hand-written types drift further from the backend as the app grows. | The types are generated from FastAPI's own description of the API. `test_openapi.py` fails if the API changes and nobody regenerates them. | Nothing more. |

### What this could break

- **Your data.** The tests never touch `data/accountable.db`, because they use `ACCOUNTABLE_DB` and their own ports. `npm run seed` asks before deleting anything.
- **A running app.** `npm test` can run while `npm run dev` is running, because they use different ports and databases.
- **The documents.** The README, the intent, the stack and the mockups aren't edited.
- **No existing features.** There's no application code yet, so there's nothing else to break.

### Decided against

| Option | Why not |
|---|---|
| An ORM, or Alembic migrations | The stack says SQLAlchemy Core, and the spec says no migrations until Supabase (concern 14). |
| A component kit such as MUI, or Tailwind | The brand's look is specific. Radix primitives and CSS Modules follow it with nothing to override. |
| Windowing the board from the start | It makes dragging harder. It's added only if the Phase 6 measurement needs it. |
| Live updates over WebSockets | There's one user. Refetching after each change is enough. |
| Testing against a production build | People run `npm run dev`, so the tests use that too. |
| A test-only reset endpoint | It would put a delete-everything endpoint in the app. The tests run the seed command instead, which also checks RN4. |
| A date-picker library | The browser's own inputs work offline and with the keyboard. |
| Restarting the test backend in the middle of a run | It's fragile on Windows. A second backend on the same file proves the same thing: a new process sees every saved change. pytest checks a real restart. |
| `open` and `tree-kill` from npm in `dev.mjs` | `dev.mjs` runs before `npm install`, so it uses only what comes with Node. |

## Proof

`npm test` runs everything: the frontend's type check, then Vitest, then pytest, then Playwright. Each part runs even if an earlier one fails, and a summary at the end says which passed. Each part can also run on its own: `npm test --workspace frontend` (type check and Vitest), `uv run pytest` and `npx playwright test`.

### Backend unit tests (pytest, `backend/tests/`)

| File | What it checks |
|---|---|
| `test_health.py` | `/api/health` answers. |
| `test_db.py` | Foreign keys are switched on. The CHECKs refuse a bad stage, a negative value, a probability of 101, and an activity with both or neither of contact and deal. The database itself does the unlinking and deleting. |
| `test_rules.py` | **Probability:** each of the six stages sets its usual probability (ST1). A probability typed by hand stays until the next stage change. A request that sets both stage and probability keeps the probability given. |
| | **Close date:** Won and Lost set it to today (ST2). A close date given in the same request is kept, and one after today is refused. Moving out of Won or Lost keeps it (ST6). |
| | **Customers:** a win makes the main contact a customer, with "Became a customer when ... was won". There's no entry if they were already a customer, and nothing happens without a main contact. Moving out of Won leaves them as a customer (ST3). |
| | **Entries:** each stage change logs "Moved from Proposal to Negotiation" dated now (ST4). A move within a column logs nothing. |
| | **Deals added closed:** one added into Won gets today, a customer and no stage entry. One added into Lost gets today (ST5). |
| | **Furthest stage:** it moves forward, never back. Lost doesn't count, so New to Lost keeps New (ST7). |
| | **Expected revenue:** $12,345 at 25% is $3,086, $2 at 25% rounds up to $1, and totals add each deal's own rounding. |
| | **Late:** a deal due yesterday is late. One due today, one with no date and a won one aren't. |
| `test_positions.py` | **Drops:** at the top, in the middle, at the bottom and into an empty column. A drop within a column, both up and down. |
| | **Refused:** an `after_id` at another stage. |
| | **Renumbering:** 60 drops into the same gap trigger it, and the order is kept. |
| | **The top of the column:** a stage change in the form and a new deal both go there. |
| | **Hidden deals:** won deals older than 30 days don't upset the order of the ones on the board. |
| `test_deletes.py` | **Organizations:** deleting one keeps its contacts and deals, with no organization. |
| | **Contacts:** deleting one keeps its deals, with no main contact. It deletes the contact's activities and keeps the deals' activities. |
| | **Deals:** deleting one deletes its activities. |
| | **Impact:** each delete-impact count is right. A deleted record is 404. |
| `test_activities.py` | **Logging:** it needs a description and exactly one link, and When starts at now. |
| | **Done:** it needs a follow-up date, and clearing the date clears Done. |
| | **Editing:** an edited automatic entry keeps its kind. Edits and deletes work. |
| `test_timelines.py` | **What each shows:** a deal shows its own entries. A contact shows theirs, plus those on deals where they're now the main contact. An organization shows its contacts' and deals' entries, each one once, including an entry on a deal whose main contact is at the same organization. |
| | **Following the links:** changing a deal's main contact moves its history to the new contact (concern 6). |
| | **Order and paging:** newest first, with ties in a fixed order. 50 entries, then `has_more`. Each item names the record it was logged on. |
| `test_listing.py` | **Search:** for each table, every listed field, any part of it, ignoring case. `%` and `_` match literally. |
| | **Sorting:** every column, both ways. Blanks last both ways. Stage and status in their own order. The default sorts. |
| | **Paging:** 25 to a page, the right total, and a page past the end returns the last page. |
| | **Contacts:** the status filter together with the search, and its counts. |
| | **Organizations:** the contact and open-deal counts and the open value. |
| `test_validation.py` | **Required:** each record's required fields, with their messages. A new deal needs a name, an organization and a value. |
| | **Numbers:** whole dollars from $0 to the cap, and a probability from 0 to 100. |
| | **Email:** it has to look like one. |
| | **Organizations and contacts:** a main contact from another organization is refused. Changing the organization clears the main contact. An existing deal with no organization saves (FM5). |
| `test_pipeline.py` | **Columns:** six, in order. The open columns hold every open deal. Won and Lost include a deal closed 29 days ago and leave out one closed 30 days ago. |
| | **Figures:** the counts, values and expected revenue for each column and for the board, and no expected revenue for Won and Lost. |
| | **Cards:** `is_late` on each card, and the cards in position order. |
| `test_dashboard.py` | Built on hand-worked data with today as Dec 1, 2026. |
| | **Headline figures:** the open pipeline, its count and its split by stage, and the expected revenue. Won this month, won last month and won in the last 12 months. |
| | **Months:** 12 of them, oldest first, empty ones at zero, each win in the month it was won. |
| | **Funnel:** each stage's count, value and share, counting only deals created in the last 12 months. |
| | **Follow-ups:** overdue oldest first. Upcoming from today to 7 days, soonest first. Done ones and those 8 days away are left out. |
| | **Recent activity:** the 10 latest up to now, with future entries left out. |
| | **No data:** everything at zero (DB8). |
| `test_seed.py` | **Promises:** every one in SD2 to SD5, checked by counting. For example: at least eight industries, contacts at every status, every main contact of a won deal a customer, a win in each of the last 12 months, and at least 4 wins and 3 losses in the last 30 days. |
| | **Histories:** each deal's stage-change entries match its stage path, and its furthest stage matches too. |
| | **Repeatable:** seeding twice on the same day gives the same data (SD6). |
| | **`--large`:** the sizes are right. |
| | **Resetting:** it works with another connection open (RN4). |
| | **The prompt:** it refuses anything but `yes`, it accepts `yes`, and `--yes` skips it. |
| `test_persistence.py` | **Saved for good:** after a change, closing the engine and starting a new app on the same file shows the change (RN3). |
| | **First start:** a new file gets the sample data. An existing empty database isn't seeded again. |
| `test_openapi.py` | The committed `frontend/openapi.json` matches the API, so the frontend's generated types can't fall behind it. |

### Frontend unit tests (Vitest, beside the code)

| File | What it checks |
|---|---|
| `lib/format.test.ts` | **Money:** $12,500 and $0. Short money: $950, $120K and $1.2M. |
| | **Dates and times:** "Dec 1, 2026" and "Dec 1, 2026 at 3:20 PM", even in a time zone behind UTC. "Won Dec 1". |
| | **Follow-ups:** Due today, Due tomorrow, Due in 3 days, Due Dec 12, 1 day overdue, 2 days overdue and Done. |
| | **Percentages and plurals.** |
| `lib/deals.test.ts` | **Expected revenue:** the same cases as pytest, so the two agree. |
| | **Late:** `isLate()`. |
| | **Moving between columns:** `applyMove()` sets the probability, the Won and Lost close date and every column and board figure. |
| | **Moving within a column:** it reorders the cards and leaves the figures as they were. |
| | **The top and Won:** an empty `after_id` puts the card at the top. Moving to Won takes its expected revenue off the board. |
| `lib/pager.test.ts` | "1–25 of 2,340", "26–50 of 2,340", "2,326–2,340 of 2,340", no results, and page numbers with gaps. |
| `lib/deleteText.test.ts` | Each example in DE1 word for word. Counts of zero are left out, and singular and plural are right. |
| `lib/schemas.test.ts` | "Enter a name", "Choose an organization" and "Enter a value". Whole dollars with commas allowed. A probability from 0 to 100. Email. A won or lost close date not after today. Done needs a follow-up date. |
| `forms/DealForm.test.tsx` | Changing the stage sets the probability. Won and Lost fill in today. Both can be changed again before saving (FM6). |
| `components/ConfirmDelete.test.tsx` | Cancel has focus, the wording comes from the impact counts, and Delete calls the delete. |
| `lib/useTableParams.test.ts` | Search, sort, page and status are read from and written to the address. A new search goes back to page 1. |

### End-to-end tests (Playwright, `e2e/`)

**Every test** fails on any console error or warning, and on any request that leaves the computer (RN6). Each file starts by resetting the data with `reseed()`.

| File | Success criterion | What it does |
|---|---|---|
| `01-start.spec.ts` | 1 | **Opening:** the app opens on the Dashboard, with sample figures in every panel. |
| | | **Every section:** each one shows sample records, and the rail marks the current section. |
| | | **Wrong addresses:** an unknown address shows Page not found. A deleted deal's address shows "This deal no longer exists". |
| | | **A stopped backend:** with the API blocked, the "Accountable has stopped" notice shows, not a blank page. |
| `02-tables.spec.ts` | 2 | **For each table:** add, search, sort by each column, and page with Next, Previous and a page number. Edit, then delete. |
| | | **Saved:** each change is still there after a refresh, and `secondBackend()` sees it too. |
| | | **A new deal:** saving one with nothing filled in shows the three messages. |
| | | **Deleting:** the dialog's wording is right, and the linked records stay, unlinked. |
| | | **The address:** search and sort survive a refresh and Back. |
| | | **Reseeding:** running the seed command, then refreshing, brings back the sample data. |
| `03-filters-and-links.spec.ts` | 3 | **The status filter:** its counts, alone and with a search. |
| | | **Record pages:** an organization's page lists its contacts, deals and figures. A contact's page shows their organization and deals. A deal's page shows its organization and main contact. |
| | | **Links:** linked names open their records. |
| | | **The picker:** Add "Name" creates an organization from the contact form. |
| `04-pipeline.spec.ts` | 4 | **To another column:** dragging a card there changes its stage and probability in the Deals table and shows the right message. |
| | | **Positions:** cards dropped at the top, in the middle and at the bottom of their own column stay there after a refresh. |
| | | **Instant figures:** with the server's reply delayed, the board's and the columns' figures change at once. |
| | | **Adding:** a deal added with a column's + starts at that stage, at the top. |
| | | **Late and closed cards:** late cards show the Late chip. A deal won 40 days ago is in the Deals table but not on the board. |
| | | **Keyboard:** Space, the arrow keys and Space move a card to another column. |
| `05-timelines.spec.ts` | 5 | **On a contact:** an activity logged there shows at the top of their timeline. |
| | | **On a deal:** an activity logged there shows in the deal's, the main contact's and the organization's timelines. |
| | | **Automatic entries:** dragging a deal adds a stage-change entry, and winning one adds a became-customer entry. |
| | | **Follow-ups:** one due in 3 days shows under Next 7 days on the dashboard. Ticking it removes it, and Undo brings it back. |
| | | **Editing and paging:** entries can be edited and deleted, and Show more appears after 50. |
| `06-dashboard.spec.ts` | 6 | **The figures:** each one on screen equals what the API returns, and the open pipeline equals the sum over every open deal fetched page by page. |
| | | **A win:** dragging a deal to Won adds its value and one deal to this month, sets its close date to today, and makes its main contact a customer. |
| | | **A new follow-up:** it shows on the dashboard without a reload. |
| `07-screens.spec.ts` | 7 | **Screenshots:** every screen at 1520px and at 1280px, saved to `test-results/screens/` to compare by eye with mockup 4. |
| | | **Narrow screens:** the rail shrinks below 1360px, and nothing overlaps at 1024px. |
| `08-speed.spec.ts` | 8 | **The large data:** with `--large`, each screen shows its data within a second of clicking the rail. |
| | | **Tables:** search, sort and paging take under half a second. |
| | | **Instant changes:** with the server's replies delayed by 2 seconds, a drag, an edit and an add show at once. |
| | | **No freezes while dragging:** with 1,000 cards on the board, no task takes over 200ms during a drag. The tests run in development, where React is several times slower, so this catches freezes, not small stutters. Smoothness is checked in the production build in Phase 6. |
| `09-console.spec.ts` | 9 | **Clean screens:** every screen, form and dialog is opened with no console errors or warnings. |
| | | **Accessibility:** axe finds no serious or critical problems on any screen, contrast included (QA3). |
| | | **Offline:** no request goes beyond the computer. |

### Requirements and their tests

| Requirements | Tests |
|---|---|
| SH1 to SH6 | `01-start`, `07-screens`, `useTableParams.test` |
| TB1 to TB8 | `test_listing`, `pager.test`, `02-tables`, `03-filters-and-links` |
| FM1 to FM9 | `test_validation`, `schemas.test`, `DealForm.test`, `02-tables`, `03-filters-and-links` |
| DE1 to DE4 | `test_deletes`, `deleteText.test`, `ConfirmDelete.test`, `02-tables` |
| ST1 to ST7 | `test_rules`, `04-pipeline`, `05-timelines`, `06-dashboard` |
| AC1 to AC6 | `test_activities`, `test_timelines`, `05-timelines` |
| RP1 to RP4 | `03-filters-and-links` |
| PL1 to PL8 | `test_pipeline`, `test_positions`, `deals.test`, `04-pipeline`, `08-speed` |
| DB1 to DB8 | `test_dashboard`, `01-start`, `05-timelines`, `06-dashboard` |
| SD1 to SD7 | `test_seed` |
| RN1 to RN6 | Phase 1's checkpoint, `test_persistence`, `test_seed`, `02-tables`, `09-console` |
| PF1 to PF3 | `08-speed` |
| QA1 to QA4 | `09-console`, `07-screens`, the hand check |

### The hand check (criterion 9)

Passing tests isn't enough. Before the MVP is called done, someone uses it in Chrome the way a salesperson would, with the console open:

1. Start it with `npm run dev` and land on the dashboard.
2. Add an organization, a contact at it, and a deal with that contact.
3. Log a call on the deal with a follow-up in 2 days, and see it on the dashboard.
4. Drag the deal through every stage to Won, and read each message.
5. Check the deal's timeline, the contact's status and timeline, the organization's timeline and the dashboard's figures.
6. Reorder cards in a column and refresh.
7. Tick the follow-up as done, then undo it.
8. Search, sort and page each table, and filter contacts by status.
9. Edit and delete one of each record and read each dialog.
10. Stop and restart the app, and check everything is still there.
11. Do one full pass with only the keyboard.
12. Run `npm run seed`, type `yes`, and refresh.

Every screen is checked by eye against mockup 4 and the spec, and the console stays clean throughout.
