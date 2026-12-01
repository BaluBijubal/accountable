The MVP is built on the `mvp` branch, following `docs/plan.md`. All eight phases are done and `npm test` passes. What's left before it's called done is the hand check (criterion 9), which a person does: see Next.

## Running Accountable

### What you need

- **Node.js 24 or later.** Install the current LTS from [nodejs.org](https://nodejs.org). Check with `node --version`.
- **uv**, which runs the Python backend. Install it from [docs.astral.sh/uv](https://docs.astral.sh/uv/getting-started/installation/), then open a new terminal. Check with `uv --version`.
- **Google Chrome**, for the end-to-end tests.

You don't need to install Python: uv downloads Python 3.12 the first time. The first run needs the internet once, to fetch the packages; after that Accountable never does.

### Start it

```
npm run dev
```

The first time, this installs everything (a minute or two). Then it starts the backend on 127.0.0.1:8000 and the frontend on localhost:5173, and opens the dashboard in your browser. A new database is filled with the sample data. Press Ctrl+C to stop both. If Accountable is already running, `npm run dev` just opens the browser. If port 8000 or 5173 is taken by another program, it says which.

### Test it

```
npm test
```

This runs every test in four parts: the frontend's type check, Vitest (the frontend's unit tests), pytest (the backend) and Playwright (the whole app in Chrome). Each part runs even if an earlier one fails, a summary at the end says which passed, and `npm test` fails if any test fails. A test left as `.only` counts as a failure, so it can't quietly skip the others. The tests use their own database and ports (8001 and 5174), so they never touch your data and can run while `npm run dev` is running. Each part also runs on its own: `npm test --workspace frontend` (type check and Vitest), `uv run pytest` and `npx playwright test`. Screenshots of every screen land in `test-results/screens/`.

After a change to the API, run `npm run types` to regenerate `frontend/openapi.json` and the frontend's types; `test_openapi.py` fails until you do.

### Reset the data

```
npm run seed
```

This says how many of each record it will delete, and asks you to type `yes`. It works while the app is running; refresh the browser afterwards. `npm run seed -- --yes` skips the question, and `npm run seed -- --large` loads 3,000 organizations, contacts and deals for speed checks.

### Back it up

Everything lives in one file, `data/accountable.db`. To back it up, stop Accountable (Ctrl+C) and copy `data/accountable.db` somewhere safe. To restore, stop Accountable and copy it back. Git ignores the `data/` folder.

### Worth knowing

- On SQLite, search ignores case for A to Z only, so an accented letter matches only its own case. The sample names don't use accents, and Postgres handles them when Accountable moves to Supabase.
- Windows and Chrome are the tested platform and browser.

## Done

- Plan: `docs/intent.md` updated with the answers from the interview (business, deleting, stage probabilities, timelines, won and lost deals, dashboard windows, required fields, table paging, the pipeline's Won and Lost columns, automatic timeline entries and a speed target).
- Design: `docs/spec.md` written, with the requirements and the design. Its six decisions are agreed, and the ones that affect the stack (bundled fonts, the database file, the reset prompt, test ports, tested platforms) are in `docs/TECH_STACK.md`.
- Design: three mockups of the dashboard and pipeline in `docs/mockups/` (`1-midnight-rail`, `2-flow`, `3-desk`), each with a Playwright screenshot beside it, sharing the sample data in `shared.js`.
- Design: the chosen design is `docs/mockups/4-chosen-design.html`: mockup 1's rail and dashboard, mockup 3's sales funnel and mockup 2's pipeline. `docs/spec.md` records the choice under Chosen design, and its Screens and Visual design sections match it.

- Build: `docs/plan.md` written: the files that change, eight phases of work, the risks and the tests that prove it. Revised to prepare for Supabase and Render: one place reads the clock on each side, queries that also run on Postgres, API types generated from the backend, and the drag measured in a production build.

- Build, Phase 1 (skeleton and the one command): the root `package.json` with npm workspaces, `pyproject.toml` and `.python-version` (uv installs Python 3.12), a FastAPI backend with `GET /api/health`, a Vite + React + TypeScript frontend with mockup 4's Midnight rail (it shrinks to icons with tooltips below 1360px), the five sections and Page not found, and `scripts/dev.mjs` behind `npm run dev`. `npm test` runs Vitest, pytest and Playwright. Checked: a copy of the repo with no `node_modules` or `.venv` installs in about 20 seconds; when one server stops, the other is stopped too and ports 8000 and 5173 are free; a port taken by another program is reported by number.

- Build, Phase 2 (database, rules and sample data): the four tables in `backend/accountable/db.py` with their CHECKs, foreign keys (`SET NULL` and `CASCADE`) and indexes; WAL, a 5-second busy timeout, and `BEGIN IMMEDIATE` for writes. `rules.py` holds the stage rules (ST1 to ST7), positions and renumbering, expected revenue and late deals. `seed.py` builds the sample data from a fixed skeleton (wins each month, recent wins and losses, late deals, follow-ups) and is repeatable for a given day; `--large` makes 3,000 organizations, contacts and deals and about 6,700 activities. A new database file is seeded on first start; an existing empty one isn't. `npm run seed` asks first, and without a terminal it stops and points to `--yes`. pytest: 86 tests.

- Build, Phase 3 (the API): every endpoint in the spec's API table, plus `GET /api/organizations/industries`. Errors are 404 `{"detail": "Deal not found"}` or 422 `{"detail": [{"field", "message"}]}` with plain-English messages. Tables search with escaped `ilike()`, sort with blanks last and `id` breaking ties, and return the last page for a page past the end. `POST /api/deals/{id}/move` returns the deal and what changed. `npm run types` writes `frontend/openapi.json` and `frontend/src/api/schema.d.ts`; `test_openapi.py` fails if they fall behind. pytest: 185 tests.

- Build, Phase 4 (frontend foundations): the API client (`ApiError` with field messages, `BackendDownError` and the "Accountable has stopped" notice that checks `/api/health` every 3 seconds), the shared instant-update pattern in `api/mutations.ts` (cancel, save a copy, update, put back on failure, refetch when the last change settles), query and mutation hooks for each part of the API, formatting (`format.ts`, the only place the frontend reads the clock), stages, `applyMove()` and the board's figures, the delete wording, the pager, the Zod schemas with the backend's messages, and the components: buttons, chips, panels, dialogs, "Discard changes?", the delete confirmation, the searchable pickers with Add "Name", and the message pill. The four forms are built. Vitest: 73 tests.

- Build, Phase 5 (tables, record pages and timelines): the shared `DataTable` on TanStack Table in manual mode, the pager, the search (which waited 300ms after typing; 200ms since Phase 8), the status filter with counts, and `useTableParams`, which keeps search, sort, page and status in the address. The Organizations, Contacts and Deals tables with Add, Edit and Delete, empty states and Clear search. The three record pages with their linked records, Add contact and Add deal on an organization, the deal's row of six stages, and the timeline with Log activity, Edit, Delete, ticking follow-ups with Undo, and Show more. Deleting from a page goes back to its table without asking again for the deleted record. Vite 8 refuses a second dev server for the same project, so the end-to-end tests start theirs with `--bypass-lock`. End-to-end: `02-tables`, `03-filters-and-links` and the timeline parts of `05-timelines` pass.

- Build, Phase 6 (pipeline), the measurement. With `npm run seed -- --large` (1,000 open cards and 258 won or lost in the last 30 days), a card was dragged across to another column and up and down in it while Chrome recorded long tasks and frame times. Two runs each, the worst task in each moment:

  | Build | Columns | Picking a card up | Crossing into another column | The drop |
  |---|---|---|---|---|
  | Development | every card drawn | 403–408ms | 120–212ms | 121–131ms |
  | Production (`vite build`, `vite preview`) | every card drawn | 171–175ms | 104–111ms | 58–60ms |
  | Development | only cards in view | 86ms | 52ms | none over 50ms |
  | Production | only cards in view | none over 50ms (worst frame 28ms) | none | none (worst frame 42ms) |

  The production build had tasks over 50ms with every card drawn, so each column now draws only the cards in view, with `@tanstack/react-virtual`, and the drop position is worked out from the board's data. The card being dragged is always drawn. In development, right after a code change, one run reached 280ms while the dev server recompiled; later runs stayed under 90ms.

- Build, Phase 6 (pipeline), the board: the figures beside the title, six columns with tinted headings, figures and a white + button, cards with the probability bar, Late chip and "Won Dec 1", the lifted card and the gap where it will land, Space, the arrow keys and Space to move a card, plain-English announcements for screen readers, and a message after each drop that says what changed. dnd-kit measures the lifted card to work out where the arrow keys go, so the tilt is on a card inside a plain box: a tilted box measures wider, and the arrow keys took the card below for one to the right. A drag started within about 200ms of the last drop, while the cards are still sliding into place, can land in the wrong place; `04-pipeline` lets each drop settle, as a person does. End-to-end: `04-pipeline` passes.

- Build, Phase 7 (dashboard): the four headline panels with the open pipeline's band split by stage and its two-by-two legend; revenue won as Recharts bars with 6px rounded tops, this month striped and marked "So far" and only the best month labelled; deals won as a Cerulean line, solid to last month and dashed to this month with a hollow dot; both charts share one Midnight tooltip and mark the same month on hover; the sales funnel as Recharts bands with the stage names on the left and the shares on the right; follow-ups under Overdue and Next 7 days, ticked done with Undo; and recent activity in two columns. Checked against mockup 4 by screenshot, and with an empty database (12 months at zero, "No follow-ups due", "No activity yet"). End-to-end: `01-start`, `05-timelines` and `06-dashboard` pass.

- Build, Phase 8 (speed, finish and checks):
  - **Speed** (`08-speed`, with `--large`). In development, each screen first took 800–1,070ms to show after clicking the rail. Chrome's profiler put the time in React's development build: StrictMode draws every component twice, and each of the 50 Edit and Delete buttons on a table page had its own Radix tooltip. StrictMode is now off (the development build is what people run), the icon buttons' tooltips are plain CSS, and the rail starts fetching a section's data as it's pointed at. Each screen now shows in 190–790ms, and sort and paging take about 200ms. With the plan's 300ms wait after typing, searching took just over the half second PF1 allows, so the wait is now 200ms (`docs/plan.md` corrected) and searching takes about 400ms. The production build shows each screen in 64–160ms. With the server's replies held for 2 seconds, a drag, an edit and an add show at once, and a drag with 1,000 cards has no task over 200ms in development.
  - **Screens** (`07-screens`): every screen at 1520px and 1280px, compared by eye with mockup 4, and the rail at 216px, then 72px with tooltips below 1360px. At 1024px the headline figures ran past their panels, the Contacts toolbar was 10px too wide, and a column title ran under its + button. Below 1200px the headline panels now go two by two, the search box can shrink, and the board's spacing tightens. The test now fails if any text spills out of its box at 1024px.
  - **Console and accessibility** (`09-console`): every screen, form and dialog opens with no console errors or warnings. axe found the status filter's unselected options at 4.3:1 on their grey track, the muted text in the pipeline's tinted column headings below 4.5:1, segments of the dashboard's pipeline band with labels but no role, and cards whose accessible name left out their date and probability. All are fixed. A stronger muted shade, `--ink-muted-strong` (#44616B, 4.6 to 5.3:1 on every tint), is used on tints. axe now finds no serious or critical problems on any screen or dialog.
  - **Tests**: Vitest 78, pytest 185, Playwright 42, all passing.
  - **From a fresh copy**: the files a commit would hold (no `node_modules`, `.venv` or `data`) were copied to an empty folder and `npm test` run there. It installed everything, and Vitest and pytest passed. Two Playwright tests failed: one because the computer's network changed mid-test (`net::ERR_NETWORK_CHANGED`), and one because the test read a table's title before its count arrived. With that test made to wait for the count, all 42 passed there.

- Tests: `npm test` now runs `scripts/test.mjs`, which runs the type check, Vitest, pytest and Playwright in turn, runs each even if an earlier one fails, prints a summary, and exits with 1 if any failed. Before, a failure stopped the rest, so one run could hide another part's failures. Vitest (`allowOnly: false`) and Playwright (`forbidOnly: true`) now fail on a test left as `.only`. Checked with a type error and a failing test in each suite: every part ran, all four were reported as failed, and the exit code was 1. With those removed, all four pass. `AGENTS.md` now says to run `npm test` before calling work finished.

- Design check against mockup 4: the running app and the mockup were screenshotted at the mockup's 1440px frame with Playwright, and each piece of text was matched between the two and its position, size and type compared. The differences, all now fixed:
  - **Dashboard.** The header was 6px taller than the mockup's, because the page header kept a 40px minimum for a button the dashboard doesn't have. The date was 20px, not 21px. The headline labels and the Overdue and Next 7 days headings had a tighter line than the mockup's, and the follow-up count chips were 22px, not 19px. Recent activity's rows were 1.5px taller, because the "on …" link sat in a 14px line. The revenue chart's axis sat 4px to the right. The deals-won chart started its line at the axis rather than in the middle of January's slot, and didn't label its best month (the latest of any tie, as the mockup does). The funnel's bands were 12px too wide and 8px right of centre.
  - **Pipeline.** The column headings were 3px shorter, and the cards started 2px lower. A card dragged to another column left no trace in its old one; the spec and the mockup have its old place fade, so a faded copy now stays there until the drop (`04-pipeline` checks it, and fails without it).
  - **Messages.** They had less padding than the mockup's pill, and any message wider than 356px started at the centre line and ran off to the right, so the mockup's "Moved to Won." message sat 98px right of centre. Now centred.
  - **Left as they are, on purpose:** the muted text in the column headings stays at `--ink-muted-strong` for contrast (axe), and Recent activity's times stay in the spec's "Dec 1, 2026 at 3:20 PM" form, where the mockup has "Today, 10:42 AM".
  - Screenshots of the mockup, the app before and the app after are in `tmp/screenshots/`, which git ignores.

## Next

- **The hand check (criterion 9).** Passing tests isn't enough: before the MVP is called done, a person uses it in Chrome the way a salesperson would, with the console open, following the 12 steps under "The hand check" in `docs/plan.md`, and checks each screen by eye against mockup 4 and the spec.
