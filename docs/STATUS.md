The MVP is built on the `mvp` branch, following `docs/changes/mvp/plan.md`. All eight phases are done and `npm test` passes. What's left before it's called done is the hand check (criterion 9), which a person does: see Next.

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

`npm run dev` runs in local mode: the data stays in SQLite on this computer, and the sign-in is a stand-in that never reaches Supabase. The sign-in screen starts filled in with Robin Voss, so Sign in works with one click. Any email signs in, with any password: `tess@example.com` is Tess Marsh, and any other email, such as `sam@example.com`, signs in as a person with no display name, whose email shows instead.

### Run the built app on this computer

```
npm start
```

This runs Accountable the way Render does, to try it before a deploy (RN7): it installs what's missing, builds the frontend, then starts one server at http://127.0.0.1:8080 that signs in with Supabase and keeps the data in Postgres on Supabase. It reads the three settings from `.env`: copy `.env.example` to `.env` and fill in the values (see "Set up Supabase" below). If one is missing, it says which. The first start brings Supabase's tables up to date and loads the sample data into them. Ctrl+C stops it. Only `npm start` reads `.env`.

### Set up Supabase

Once, in [Supabase's dashboard](https://supabase.com/dashboard), for the team's project:

1. **Turn sign-ups off:** Authentication, Sign In / Providers, then switch off "Allow new users to sign up", so nobody can add themselves (concern 25). On the same page, check "Allow anonymous sign-ins" is off too: an anonymous visitor's token would get into Accountable.
2. **Use asymmetric signing keys:** Project Settings, JWT Keys. If the project still uses the legacy JWT secret, migrate to the new signing keys and rotate, so the current key is ECC (P-256) or RSA. Accountable checks tokens only against the project's published public keys, so with the legacy secret every sign-in would be refused.
3. **The settings for `.env` and Render:**
   - `SUPABASE_URL`: Project Settings, Data API, the project URL, such as `https://abcdefghijkl.supabase.co`.
   - `SUPABASE_PUBLISHABLE_KEY`: Project Settings, API Keys, the publishable key, which starts `sb_publishable_`.
   - `DATABASE_URL`: the Connect button at the top, then Connection String, then **Session pooler**. Put the database password in place of `[YOUR-PASSWORD]`. If the password holds any of `@ # / % : ?`, write each as its URL code, such as `%40` for `@`, or the address is misread. The session pooler works over IPv4; the direct connection needs IPv6, which Render's free plan doesn't have.
4. **Check Supabase's Data API finds nothing** (concern 29), after the first `npm start` has made the tables. Advisors, Security Advisor should show no "RLS disabled" error. Then ask for the contacts the way anyone with the public key could, with the project URL and the publishable key from step 3:

   ```
   curl "<SUPABASE_URL>/rest/v1/contacts?select=name" -H "apikey: <SUPABASE_PUBLISHABLE_KEY>"
   ```

   It must answer `[]` or an error, never the contacts. Accountable never uses the Data API, so it can be switched off as well: Project Settings, Data API.

### Add a person

People are added in Supabase's dashboard, never in Accountable (RN11): Authentication, Users, Add user, Create new user. Give their email and a password, and tick "Auto Confirm User". Then give them the name Accountable shows, in the SQL Editor:

```sql
update auth.users
set raw_user_meta_data = raw_user_meta_data || '{"display_name": "Maya Chen"}'
where email = 'maya@example.com';
```

Without a display name, their email shows. A changed name shows on every record from the next time they open Accountable. Tell them their password some safe way. To remove someone, delete the user: their name stays on what they added, and they're signed out once their token runs out, within an hour.

### Deploy to Render

`render.yaml` describes the service. Once, at [Render's dashboard](https://dashboard.render.com): New, Blueprint, pick this repository, and enter the three settings when it asks (the same values as in `.env`). Render then deploys `main` each time it changes, once CI has passed on it. The free plan sleeps after 15 minutes without a visit, so the first visit after that takes up to a minute. Its address is the service's onrender.com one.

### Test it

```
npm test
```

This runs every test in four parts: the frontend's type check, Vitest (the frontend's unit tests), pytest (the backend) and Playwright (the whole app in Chrome). Each part runs even if an earlier one fails, a summary at the end says which passed, and `npm test` fails if any test fails or the unit tests cover less than 80% of the code. A test left as `.only` counts as a failure, so it can't quietly skip the others. The tests use their own database and ports (8001 and 5174), so they never touch your data and can run while `npm run dev` is running. Each part also runs on its own: `npm test --workspace frontend` (type check and Vitest), `uv run pytest` (add `--cov` for coverage) and `npx playwright test`. Screenshots of every screen land in `test-results/screens/`.

### Check it

```
npm run check
```

This runs every check, then every test: Prettier and ESLint on the frontend, ruff format, ruff check and ty on the backend, gitleaks for secrets, then `npm test`. It fails if any of them fails, and the summary at the end says which passed. `npm run check:quick` does the same without the end-to-end tests, and `npm run format` fixes the formatting. The first run downloads gitleaks, so it needs the internet once.

Before each commit, a git hook formats the staged files, then checks the lint rules, the types and secrets, in about 10 seconds; the commit fails if any of them fails. `npm install` installs it. In Claude Code, a hook runs `npm run check:quick` each time Claude finishes a turn, which adds a minute or two, and sends Claude back once to fix anything that failed. Another hook stops Claude from editing `.env`.

On GitHub, every push to any branch runs gitleaks, then `npm run check:quick`, on Linux. It leaves out the end-to-end tests, so run `npm run check` on your own computer before you merge.

After a change to the API, run `npm run types` to regenerate `frontend/openapi.json` and the frontend's types; `test_openapi.py` fails until you do.

### Reset the data

```
npm run seed
```

This says how many of each record it will delete, and asks you to type `yes`. It works while the app is running; refresh the browser afterwards. `npm run seed -- --yes` skips the question, and `npm run seed -- --large` loads 3,000 organizations, contacts and deals for speed checks.

### Back it up

Under `npm run dev`, everything lives in one file, `data/accountable.db`. To back it up, stop Accountable (Ctrl+C) and copy `data/accountable.db` somewhere safe. To restore, stop Accountable and copy it back. Git ignores the whole `data/` folder, so a copy left there isn't committed either.

### Worth knowing

- Search ignores case for accented letters too, on SQLite as on Postgres: the backend gives SQLite Python's own `lower()` (concern 15).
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

- Build, Phase 6 (pipeline), the board: the figures beside the title, six columns with tinted headings, figures and a white + button, cards with the probability bar, Late chip and "Won Dec 1", the lifted card and the gap where it will land, Space, the arrow keys and Space to move a card, plain-English announcements for screen readers, and a message after each drop that says what changed. dnd-kit measures the lifted card to work out where the arrow keys go, so the tilt is on a card inside a plain box: a tilted box measures wider, and the arrow keys took the card below for one to the right. A drag started within about 200ms of the last drop, while the cards are still sliding into place, can land in the wrong place; `04-pipeline` lets each drop settle, as a person does. (Fixed after the review: see Review findings, 1.) End-to-end: `04-pipeline` passes.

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

## Review findings (against `docs/REVIEW.md`)

The `mvp` branch was reviewed against `main` in three passes: bugs, security, and how well it matches the spec and plan. Nothing was Important by the policy's definition, and `npm test` passed every part (type check, Vitest 78, pytest 185, Playwright 43). These were found, and all seven are fixed:

1. **Bug: a quick second drag could go wrong.** A drag started within about 200ms of the last drop, while the cards were still sliding into place, didn't move the card it was meant to (PL3). `04-pipeline` waited between drops, so no test caught it.
   - **Fixed.** There were two causes, and each is fixed on its own; the new test fails if either fix is undone.
   - First cause: after a drop, the lifted copy flies to the card's new place for 180ms, over the cards below, and it took any press meant for them. It's a copy, so nothing was picked up. It now lets the pointer through, and the page shows the grabbing hand while a card is dragged.
   - Second cause: for a frame or two after a drop, the board showed the old order. The cache takes the move only once any fetch in flight is cancelled, and TanStack Query passes the change on in a later task. So the lifted copy could fly back to the card's old place before it jumped to the new one, and a card pressed straight away could be the wrong one. The board now keeps the dropped order until the cache has the move. A failed move still puts the card back.
   - `04-pipeline` has a new test: three drops, each started the moment the one before is let go, then a refresh.
2. **Bug: the dashboard's speed test had almost no margin.** With `--large`, the dashboard took 904ms to show against the 1,000ms limit in `08-speed` (PF1), so the test could fail on a slower or busier computer.
   - **Fixed, mostly in the test.** The backend builds the whole dashboard in 7ms, so the time was in the browser, and most of it was the measurement itself.
   - Playwright's assertions check again after 100, 250 and 500ms, so a screen ready at 400ms counted as about 850ms. Its role lookups also work out every element's accessible name, on the page's own thread, while the dashboard is drawing.
   - `08-speed` now times each screen inside the page, from the click to the first frame with its data, using plain CSS checks. Paging is checked every 20ms, like search and sort already were.
   - The app had one real waste: when the dashboard opened with data due a refresh, it drew every panel twice, and the follow-ups list alone took about 110ms each time with the large data. Each panel now draws again only when its own data changes, and the chart points are worked out once, not once per chart.
   - Each screen now shows in about 30–95ms by the new measure. The dashboard is 70–76ms, against 904ms by the old one.
   - Worth knowing: React's own timings under Playwright varied about fourfold from one run to the next without any change, and the cause wasn't pinned down. The new measure stayed under 100ms throughout.
3. **Bug: an open form could lose what was typed.** The organization page built the organization it hands to Add contact and Add deal afresh on every redraw. The forms started again whenever what they're given changed, so a redraw while one was open would have cleared it. The same happened to any form whose record was fetched again with new data while it was open.
   - **Fixed.** The four forms now fill themselves in only when their dialog opens (`forms/useFillOnOpen.ts`). New Vitest tests check that what was typed survives a redraw, and that a form fills in afresh each time it opens.
4. **Security: the backend didn't check the `Host` header.** A web page in the same browser could have used DNS rebinding to reach the API on 127.0.0.1:8000, then read or deleted the data. Recent Chrome asks permission first; other browsers don't.
   - **Fixed.** The backend answers only requests addressed to `127.0.0.1` or `localhost` (Starlette's `TrustedHostMiddleware` in `app.py`), and refuses others with 400. pytest checks both, and its test client now uses `127.0.0.1`, not `testserver`. `docs/spec.md`'s Security section says so.
5. **Security: git didn't ignore everything in `data/`.** Only `*.db` and the `-wal` and `-shm` files were ignored, though this file said the folder was. A backup copied in as `data/accountable.db.bak` would have been committed, with every contact's name, email and phone.
   - **Fixed.** `.gitignore` now ignores the whole `/data/` folder (checked with `git check-ignore`). `docs/plan.md` records the change.
6. **Spec and plan: the documents fell behind the last change to `npm test`.** `docs/spec.md` and `docs/plan.md` still described it as Vitest, then pytest, then Playwright. The plan still listed `AGENTS.md` among the files left as they are, and this file still counted 42 Playwright tests, not 43.
   - **Fixed.** The spec's Commands table, and the plan's file tables and Proof section, now describe `scripts/test.mjs` and its four parts, and the plan lists the changes to `AGENTS.md` and `.gitignore`. The current counts are below.
7. **Spec: changing a deal's organization always cleared its main contact.** The spec says to clear it only if the contact isn't at the new organization, which matters when a main contact has moved to that organization since.
   - **Fixed, on both sides.** The deal form still clears the main contact at once. It then checks where they are now, and brings them back if they've moved to the new organization, unless another contact has been chosen meanwhile.
   - The backend follows the same rule: when the organization changes and the request sends back the same main contact, it keeps them only if they're at the new organization, and clears them otherwise rather than refusing the save. A newly chosen contact from another organization is still refused.
   - Tests: two in pytest and two in Vitest.

After these fixes, `npm test` passes every part: type check, Vitest 83, pytest 193 and Playwright 44.

## Harness

- **The docs reorganized for future changes,** on the `harness` branch. No code changed.
  - `docs/intent.md` and `docs/plan.md` moved to `docs/changes/mvp/`. The entries above that name them at their old paths mean these files.
  - `docs/spec.md` rewritten to describe the whole product as it stands today, and it's now the authority: the problem statement, who uses it, the five sections and four records, and the list of what isn't in Accountable yet came in from the intent. It also takes in what the build and the review changed or added: the industries endpoint, the error shapes, the limits on names, notes and values, the host check, columns that draw only the cards in view, the 200ms search wait, the breakpoint at 1200px, the extra color tokens, `npm run types`, `scripts/test.mjs` and what each test file covers. The requirement IDs and concern numbers are kept, since code and tests cite them.
  - `AGENTS.md` says to read `docs/spec.md` first, that each change has a folder `docs/changes/<branch name>/` with its `intent.md` and `plan.md`, that only the current change's folder is read, and that a change updates the spec on its own branch.
  - `docs/REVIEW.md` flags any code that `docs/spec.md` doesn't describe, and points the plan check at the change's own `plan.md`.
- **Coding standards added,** on the `harness` branch. No code changed. `docs/STANDARDS.md` holds the coding standards. `AGENTS.md` points to it, and `docs/REVIEW.md` has a pass that checks each change against it.
- **`npm run check` added,** on the `harness` branch. It runs Prettier and ESLint (the recommended JavaScript, TypeScript, React Hooks and accessibility rules) on the frontend, the end-to-end tests and the scripts; ruff format, ruff check and ty on the backend; gitleaks over every commit and the files on disk, allowing only the git-ignored `.env`; then `npm test`, which now fails if the unit tests cover less than 80% of the code. Every function has a complexity of at most 15 (ESLint's `complexity`, ruff's C901). `npm run check:quick` leaves out the end-to-end tests, and `npm run format` fixes the formatting. `AGENTS.md` says to run `npm run check` before calling work finished. What the checks found was fixed without weakening a rule:
  - Formatting: Prettier reformatted 57 files and ruff format 15.
  - Backend: 29 ty findings and 21 ruff findings. Update models leave out a field with Pydantic's `MISSING` in place of a `None` that broke their types, inserts read their new id with `RETURNING`, and the sample data and the API's description are unchanged.
  - Frontend: `Picker`, `DealForm` and the board were split into smaller pieces under the complexity limit. The board no longer reads refs while drawing. The picker's field is now a combobox, so it can be marked invalid, and the forms use `useWatch` in place of `watch()`. The end-to-end tests lost their `any` types.
  - Unit test coverage of the frontend went from 37% to over 97% on every measure (541 Vitest tests, against 83), with the backend replaced by `src/test/fakeApi.ts`. The backend's pytest coverage is 98%.
  - Bugs the new tests and checks found, now fixed: editing an activity whose follow-up was done unticked Done and saved it undone (AC4); the funnel's screen reader description said every share was "of New"; and a timeline follow-up's Done and overdue labels were below 4.5:1 contrast (QA3), now Midnight text on their tints.
  - Found, not fixed, for a later change: a record address with a non-numeric id, such as `/deals/abc`, still asks the API for `/api/deals/NaN`; adding an organization from the picker that the server refuses shows two messages, one wrongly blaming the connection; this month isn't marked "So far" on the revenue chart until something is won in it; and the open pipeline band's tooltips can't be reached with the keyboard.
- **Hooks added,** on the `harness` branch. `docs/spec.md` describes them under Hooks, and `AGENTS.md` says what they mean for an agent.
  - A lefthook pre-commit hook (`lefthook.yml`) formats the staged files and stages the result, then runs ESLint, ruff check, tsc, ty and gitleaks on the staged changes. It leaves out the tests. `scripts/gitleaks.mjs` gained `--staged` for it. Tested by running it on staged files that only needed formatting (they were formatted and re-staged, and it passed in 11 seconds), then by a real `git commit` of files with an ESLint error, a type error in each language, a ruff error and a made-up GitHub token. Each check caught its own error, and the commit was refused.
  - A Claude Code Stop hook (`.claude/hooks/check-on-stop.mjs`) runs `npm run check:quick` and sends Claude back once with what failed. Tested by piping Claude Code's input into it: on a clean tree it stays silent; with files that fail Prettier, ESLint and ruff it blocks, naming those three parts with their errors; marked as a second stop it lets Claude stop at once. Then tested in a real Claude Code session (`claude -p`, with its editing and shell tools removed) against those failing files: the hook blocked the first stop and sent back the errors, Claude couldn't fix them, and its second stop was allowed.
  - A Claude Code PreToolUse hook (`.claude/hooks/protect-env.mjs`) blocks any edit to `.env`. Tested with 35 cases piped into it: edits of `.env`, `frontend/.env`, `.ENV`, `.env.` and `.env::$DATA` by every file tool, and shell commands that redirect into, copy over, edit, move or delete `.env` in Bash and PowerShell, are blocked; `.env.example`, `process.env`, `$env:PATH`, reading commands and ordinary edits aren't. Then live: writing a throwaway `tmp/hook-test/.env` with Write, Bash and PowerShell was blocked each time before anything ran.
  - Prettier and ESLint now cover `.claude/hooks/` and `lefthook.yml`, and ESLint leaves out `.claude/worktrees/`, which holds other copies of the repo.
  - Fixed: the permission rules in `.claude/settings.json` were written with square brackets (`Read[./.env]`), which Claude Code ignores ("matches no known tool"), so Claude could read `.env`, and `npm test` and `git push` weren't treated as intended. They now use parentheses (`Read(./.env)`). Tested in a throwaway project: with brackets Claude read the file, and with parentheses the read was denied.
- **CI added,** on the `harness` branch. `docs/spec.md` describes it under CI. `.github/workflows/ci.yml` runs one job, `check`, on every push to any branch, on GitHub's Ubuntu runner, with no secrets.
  - It checks out every commit and runs gitleaks first, so a leaked secret fails the run before anything else is installed.
  - Then it installs Node 26 and the latest uv (`astral-sh/setup-uv@v10.4.1`), installs the packages exactly as locked (`npm ci`, `uv sync --locked`), and runs `npm run check` with the runner's Google Chrome.
  - If the run fails, it uploads the Playwright report. When `CI` is set, Playwright now writes an HTML report as well as its list; local runs are unchanged. Prettier now covers `.github/`.
  - Tested in three ways. A script parsed the workflow and checked the trigger, the one job, the order of the steps, that no secret is used, and that every input given to an action is one that action declares at that version. (actionlint was meant to check it too, but downloading it was blocked here.) A test made to fail, run with `CI=true`, left a report holding its trace and screenshot; without `CI`, there was no report. The workflow's steps then ran on Ubuntu (WSL) in a fresh clone. gitleaks downloaded its Linux build and passed, then failed on a commit with a made-up GitHub token. `npm ci` and `uv sync --locked` passed, so the lockfiles made on Windows work on Linux, and `npm run check:quick` passed every part.
  - Not yet run: the workflow on GitHub itself, and the end-to-end tests on Linux (WSL has no Chrome, and installing it needs sudo). The first push runs both.
- **Harness improvement step added,** on the `harness` branch. No code changed. `docs/IMPROVE.md` says how to improve the harness from what went wrong on a change, and `AGENTS.md` says to follow it at Deploy, after the review fixes and before the merge.

## Dark mode (the `dark-mode` branch)

- **Intent and spec written.** `docs/changes/dark-mode/intent.md` holds the answers to three questions: the toggle sits at the foot of the rail, the browser remembers the choice, and axe and the console checks run in both modes. `docs/spec.md` describes dark mode (SH7, concerns 16 to 19, the Color tokens and Dark mode sections).
- **Plan written:** `docs/changes/dark-mode/plan.md`, in six phases. Phase 0 records light mode to the pixel. Phase 1 turns every color into a token, with no visible change. Phase 2 adds the dark values and the switch underneath, Phase 3 the toggle, Phase 4 the end-to-end tests in both modes, and Phase 5 the screenshots and the hand check.
- The dark values were worked out for contrast with a script, from the brand's dark surfaces (page `#04232E`, black panels, Sea Mist text).
- **Phase 0: light mode recorded.** A throwaway Playwright check in `tmp/light-check/` (git ignores it) took 37 pictures on the starting commit: every screen at 1520px and 1280px, and the states a screen alone misses (a row, a card, a stage and a rail section on hover, the icon buttons' tooltips, the focus ring, the chart tooltip, the deal form with and without its messages, the delete dialog, an open picker, a tick box on hover, a message with Undo, an error message, a timeline's overdue follow-up, a lifted card, the + button on hover and "Accountable has stopped"). Later runs compare against them pixel for pixel. Chrome's antialiasing sometimes changes by one level between identical runs, so the check retries a failed picture twice; a real change fails every time.
- **Phase 1: every color is a token, and light mode hasn't changed.** `styles/tokens.test.ts` fails on any raw color (hex, also URL-encoded, `rgb()`, `rgba()`, `hsl()`) outside `tokens.css`, and on any `var(--…)` that `tokens.css` doesn't define. It first found 85 raw colors in 20 files. They're now tokens, with Midnight's four jobs split into `--rail`, `--inverse` and `--on-inverse`, `--on-bright` and `--on-strong`. The charts, the mark and `lib/stages.ts` pass `var(--…)` strings. The light check matches every picture.
  - The select's arrow stays an image, now the token `--select-arrow`. The plan had it as a mask painted in `--ink-muted`, but Chrome draws the select's edge a little differently without a background image, so light mode changed. The arrow carries its own copy of `--ink-muted`'s value, and `tokens.test.ts` checks the two match.
  - The chart tooltip's second line was Sea Mist on Midnight. Dark mode's tooltip is Sea Mist, so the line gets its own token, `--on-inverse-muted`.
  - The form fields' focus ring now reads `--focus` too, like the one in `global.css`.
- **Phase 2: the dark values and the switch underneath.** `tokens.css` has a `:root[data-theme='dark']` block with the spec's dark values, the dark shadows with their `--edge`, and `color-scheme: dark`. `lib/theme.ts` reads the mode from `data-theme` and switches it, storing the choice under `accountable-theme`, and carries on if the browser won't store it. A few lines in `index.html` set `data-theme` before the app loads. `test/setup.ts` clears local storage and `data-theme` after each test. `tokens.test.ts` now also checks that dark mode only sets tokens light mode has, and that the text pairs of QA3 reach 4.5:1 in both modes. The light check still matches every picture.
  - Every screen, dialog, picker, message, tooltip and chart was looked at in dark mode, with the light check's states taken a second time with `dark` stored. Nothing is left in light colors.
  - Two values were tuned by eye. The Qualified and Proposal tints, Marigold and Coral at 20% over the teal page, looked olive and grey, and Proposal could hardly be told from Won and Lost. They're now 25% over black (`#403011` and `#3E231B`), which read as amber and terracotta.
  - Recharts draws the revenue chart's hovered month with a `#CCCCCC` edge of its own, which stood out on black. It now reads `--chart-hover-edge`: the same `#CCCCCC` in light mode, and `--line` in dark mode.
  - `docs/spec.md` has the three new tokens (`--select-arrow`, `--on-inverse-muted`, `--chart-hover-edge`) and the two new tints.
- **Phase 3: the toggle.** `components/ThemeToggle.tsx` sits at the foot of the rail, below the sections, styled like one but never highlighted. In light mode it shows a moon and "Dark mode", in dark mode a sun and "Light mode", and below 1360px only its icon, with its name as a tooltip. Its tests cover the icon, name and tooltip, switching both ways, what's stored, and Enter and Space; `Shell.test.tsx` checks it's in the rail after the five sections. It switched both ways on all nine screens, and fits the rail at 1520px, 1280px and in a 1024px by 640px window.
  - The light check matches with the toggle hidden, except one picture: the deal form, where 327 pixels on the edges of its inputs are lighter by 1 to 3 levels out of 255. The dialog and its fields are in exactly the same place with and without the toggle (measured), and the difference goes when the toggle is taken out, so it's Chrome rasterizing the dialog a little differently, not a change of color or layout. The other two dialog pictures match.
- **Phase 4: the end-to-end tests in both modes.** `e2e/fixtures.ts` has a `mode` option, light by default; `test.use({ mode: 'dark' })` stores dark mode before every page loads, and `expectMode` checks a page really is in the mode it should be. `07-screens` takes every screen at 1520px and 1280px in both modes (dark pictures end in `-dark.png`), and its rail test now checks that the toggle shrinks to an icon the size of the sections' with its name as a tooltip. `09-console` runs both its tests, screens and dialogs, in both modes: no console errors or warnings, and axe found no serious or critical problems in dark mode, so no token needed changing. The new `10-dark-mode` covers success criterion 2: a new browser opens light, the toggle turns the page dark at once and every section stays dark, a reload stays dark and the page is dark with the app's own script held back, pressing it again goes back to light and stays light after a reload, and an unknown stored value opens light. It was checked by breaking `index.html` two ways: with its lines turned off, the reload test fails; reading anything but `light` as dark, all five fail.
  - In the rail test, hovering the toggle straight after a section's tooltip opened no tooltip: Radix takes a pointer that jumps there in one move as still heading for the open tooltip. The test moves off the section first, as a person's mouse does.
  - The end-to-end tests went from 44 to 53, and from 2m 49s to 3m 25s on this computer: 36 seconds, about a fifth, longer. `npm run check` passes every part.
- **Phase 5: finished, apart from a person's hand check.** The 1520px screenshots of the dashboard and the pipeline in both modes are in `docs/changes/dark-mode/` (success criterion 3). A script compared all 56 rows of the spec's color, shadow and stage tables with `tokens.css`, in both modes, and every value matches. No dependency changed (`git diff main` on `package.json`, both lockfiles and `pyproject.toml` is empty). `npm run check` passes every part: 559 unit tests and 53 end-to-end tests.
  - Found in the hand check, and fixed: every reload in dark mode showed one white frame, because the page's styles came with the app's script. Recording every frame Chrome painted over five reloads showed it each time. `index.html` now links `tokens.css` and `global.css` itself, so the page has its color from the first frame, and the same recording shows no light frame. `10-dark-mode` checks that the page is dark with the app's script held back. The light check still matches, and a production build bundles the two stylesheets.
  - Checked in Chrome through Playwright, in both modes: every screen, the toggle on each of them, a card dragged with the mouse and lifted with the keyboard, each form, the delete dialog, a picker inside a form, "Discard changes?", the tooltips, messages with Undo and with an error, "Accountable has stopped", the narrow rail at 1280px and a 1024px by 640px window.
  - Still for a person, in Chrome with the console open: the browser's own date picker and select lists in dark mode (Chrome draws them itself, outside the page, so pictures of the page miss them), "Accountable has stopped" with the backend really stopped, and a look at each screen by eye in both modes. The mode's unit tests don't read the stored value, which only `index.html` does, so `10-dark-mode` is where an unknown stored value is checked; the spec's testing section says so.
- **Reviewed against `docs/REVIEW.md`:** nothing Important, and `npm run check` passed every part. Four small findings, not fixed yet:
  1. `docs/spec.md` says tooltips float on `--shadow-pop`, but only the chart tooltip does. The icon buttons' and the narrow rail's tooltips have no shadow.
  2. `plan.md` fell behind the build. It still has the select's arrow as a mask painted in `--ink-muted`, and its file list leaves out `main.tsx`, the two stylesheets `index.html` now links, `--on-inverse-muted`, `--chart-hover-edge` and the form fields' `--focus`. This file and the spec describe them all.
  3. `tokens.test.ts` finds raw colors written as hex, `rgb()` or `hsl()`, but not as names or as `oklch()` or `color-mix()`. None are used today.
  4. `ThemeToggle.test.tsx` tells the moon from the sun by lucide's class names, which breaks if lucide renames them, and its wide-screen test checks only that there's no tooltip, not that the name shows.
- **The harness improved, following `docs/IMPROVE.md`.** What went wrong: the four findings above, Prettier failing once mid-build (fixed with `npm run format`), and the Stop hook twice. The person corrected nothing along the way. Two mistakes have now happened twice:
  - **The Stop hook ran beside another check,** twice in this build. Each time an `npm run check` left running in the background was in its Vitest part, and the hook's `check:quick` failed at once because two Vitest runs refuse to share `frontend/coverage`. It wasn't a failing test, but it sent Claude back to find that out. Now each run of `scripts/parts.mjs` keeps a file named after its process id in `node_modules/.cache/check-runs/` while it lasts, and the hook lets Claude stop, saying it skipped, while one is running. It ignores a file whose process has ended or that is over 30 minutes old, since Windows soon reuses process ids. Tested with a live run, an ended one, an old one, a run that passes and one that fails, and the hook beside a real `npm run check`. `docs/spec.md` (Hooks) and `AGENTS.md` say so.
  - **The docs fell out of step with the code:** the `mvp` review's findings 6 and 7, and this review's 1 and 2. In this change, Phase 5 compared the spec's tables with `tokens.css`, but not its sentences. `AGENTS.md` now says to correct `plan.md` when the build departs from it, and to read what the change wrote in the spec and the plan against the code, sentence by sentence, before calling the build finished.
  - Only once so far, so not yet a rule: a test tied to how a library draws (finding 4). It's already in `docs/STANDARDS.md`.
  - Removed as out of date: the lines above that said nothing was built yet, that nobody had seen the dark values, and that counted the raw colors still to move.
  - `docs/IMPROVE.md` now says where to find what went wrong, to record it here whether or not it's fixed so the next round can count it, to count a mistake made twice within one change, and to fix a hook or check that misfires.

## Subagents (the `subagents` branch)

Two Claude Code subagents, in `.claude/agents/`, both on Sonnet. `docs/spec.md` describes them under Subagents, and `docs/TECH_STACK.md` lists them. No app code changed.

- **reviewer** (`reviewer.md`) reviews a branch, a commit or a range against `docs/REVIEW.md` and reports by severity: Important, Should fix, then at most five nits. The middle level is there because past reviews found real bugs that weren't Important by the policy's definition. Its tools are Read, Grep, Glob and Bash.
  - Its hook, `.claude/hooks/reviewer-read-only.mjs`, lets Bash run only commands that read. Tested with 91 command lines piped into it. Allowed: git's reading commands (diff, log, show, status, grep, blame, branch to list, merge-base, rev-parse, ls-files), quoted patterns holding `(`, `>` or `=>`, `2>&1`, `>/dev/null`, pipes, `&&`, `;`, `cd` and the text tools. Blocked: every git command that writes (checkout, commit, push, add, stash, reset, creating, deleting or renaming a branch, `-c`, `--output`), npm, uv, rm, touch, sed (since the `multi-user` branch, `sed -n` that only prints lines runs), awk, xargs, node, python, curl, redirects into a file, `$(…)` and backticks (also inside double quotes), subshells, input redirects, `tee`, `find -delete` and `-exec`, `sort -o`, `uniq` with an output file, `grep -r`, `.env` by name, through `.e*` or `.*`, or through `git diff --no-index`, and an unclosed quote. `cat .env.example` and `git grep ".env"` are allowed. Input it can't read is blocked too.
- **ui-check** (`ui-check.md`) opens each page of the running app with the Playwright MCP server, in light and dark mode, takes screenshots and checks them against the brand skill, which it preloads, and the spec. Its tools are Read, Grep, Glob and the Playwright tools, less typing, forms, dragging, uploads and `browser_run_code_unsafe`.
  - Its hook, `.claude/hooks/ui-check-files.mjs`, blocks any Playwright tool whose `filename` is outside `.playwright-mcp/`. Tested with 15 cases: names inside the folder, by a relative or absolute path, pass, as does a call with no file name. `dashboard.png`, the folder itself, `.playwright-mcp/../x.png`, `.playwright-mcp-other/`, another drive and a result aimed at `frontend/src/App.tsx` are blocked. Run live, the Playwright server saved `.playwright-mcp/path-check.png` in the project's own `.playwright-mcp/` (it resolves names against the project, not its own folder), and git ignores it.
- Prettier and ESLint pass on both hooks, and both agent files' frontmatter parses as YAML.
- `npm run check` on 2026-12-03 passed every part but the end-to-end tests, where 51 passed and 2 failed, again each time they were rerun on their own. Neither comes from this branch, which changes nothing the tests run (only `.claude/` and `docs/`). Both depend on the sample data, which is seeded relative to today, and the dark-mode build, committed on 2026-12-02, recorded all 53 passing. Not fixed here; both were fixed on the `multi-user` branch, in its phase 1:
  - `03-filters-and-links`, "an organization's page lists its contacts, deals and figures": the organization's won value, `$25,000`, also appears elsewhere on its page, so `getByText` finds two elements.
  - `07-screens`, "the rail shrinks to its icons below 1360px": after the pointer jumps from Organizations to (700, 450), the Organizations tooltip stays open.
- First used on 2026-12-03, with `npm run dev` running:
  - ui-check on the dashboard and the pipeline, in light and dark mode at 1520×1000: nothing broken, off-brand or unlike the spec, and no console errors. Its full-page screenshots only held the first screen, because each page scrolls inside its own container, so it didn't see Recent activity or the lower pipeline cards.
  - reviewer on the commit "Deploy: harness improved" (`4ec1ebf`): nothing Important, four to fix, two nits. The four are fixed below. The nits (a long line in the Stop hook, which Prettier accepts, and the name `commandStillRunning`) are left.

### Fixes from the review of "Deploy: harness improved"

- **The skip logic had no test.** `scripts/parts.test.mjs` now tests it with Node's own test runner, run by a new fifth part of `npm test`, "Scripts: node --test" (`node --test scripts/*.test.mjs`). It tests that a live run is listed, and that one whose process has ended, whose file is stale or whose name isn't a process id is ignored. It also tests the rewriting, that a run is marked before it installs, a failed install, Ctrl+C, and the Stop hook's skip. Two tests run only on Mac and Linux: on Windows, Node can't send Ctrl+C to another process, and there's no process 1 to stand for one the user may not signal. Putting each old bug back made its test fail.
- **A run's file was written after the install.** `precheck`, `precheck:quick` and `pretest` ran `scripts/dev.mjs --install-only` before the run marked itself, so the Stop hook could start a second check during the install. They're gone from `package.json`: `runParts` now marks the run, then runs the install itself, and stops with 1 if it fails. The run's file lives in `node_modules/.cache/`, so `scripts/dev.mjs` now runs `npm install` when `node_modules/.package-lock.json` is missing rather than `node_modules`.
- **The 30-minute limit went by the file's first write.** A run longer than 30 minutes stopped counting, and a killed run whose process id was reused held the hook off for up to 30 minutes. `runParts` now runs each part with `spawn` rather than `spawnSync`, so it can rewrite its file every 30 seconds, and a file not rewritten for 2 minutes is stale. Ctrl+C and closing the terminal now end the run through `process.exit`, so its file goes with it. A forced kill still leaves the file, which the hook ignores within 2 minutes.
- **The spec didn't say a skipped turn goes unchecked.** The Hooks paragraph in `docs/spec.md` now says that such a turn ends with nothing checked by the hook, so Claude reads the running check's summary when it ends, as `AGENTS.md` says.
- `docs/spec.md` (repo layout, commands, Hooks, Testing), `AGENTS.md` (five parts) and `docs/TECH_STACK.md` are updated to match. While `npm run check` ran, the Stop hook skipped and named it.
- `npm run check` on 2026-12-03, after these fixes: every part passed (the scripts' tests 10, 2 skipped on Windows) except the end-to-end tests, with 51 passed and the same 2 failures as above, `03-filters-and-links` and `07-screens`. The run's file was gone when it ended. The two Mac-and-Linux tests haven't run yet: CI runs them on the next push.

### CI without the end-to-end tests

- `.github/workflows/ci.yml` now runs `npm run check:quick` rather than `npm run check`, so CI leaves out the end-to-end tests. They run only on your own computer, in `npm run check`.
- Gone with them: the step that uploaded the Playwright report when a run failed, and the HTML report `playwright.config.ts` wrote when `CI` was set, which only that step used. Playwright now writes its list alone, everywhere. `.gitignore` and ESLint still leave out `playwright-report/`, in case someone asks Playwright for an HTML report by hand.
- `AGENTS.md`, `docs/spec.md` (repo layout and CI) and `docs/TECH_STACK.md` now say so.
- `npm run check` on 2026-12-03: every part passed but the end-to-end tests, with 51 passed and the same 2 failures as above, `03-filters-and-links` and `07-screens`. Not yet run on GitHub: the next push runs the new workflow.

## The spec split by area (on the `multi-user` branch, before its plan)

`docs/spec.md` was one file of nearly 900 lines. It's now a short summary with an index, under 100 lines, and the detail is in one file per area in `docs/specs/`. No code changed.

- **The summary** keeps the problem, what Accountable is (who uses it, the five sections, the four records and the ground rules), what isn't in it yet and the terms. Its Areas table lists each area file, with the requirement IDs it holds.
- **The area files:** `concerns.md`, `shell.md`, `records.md` (organizations, contacts and deals), `activities.md`, `pipeline.md` (with the stage changes), `dashboard.md`, `running.md` (with the sample data), `quality.md`, `architecture.md`, `data.md`, `security.md`, `visual-design.md` and `checks.md` (with the tests). Each puts its requirements first, then its design. Backend rules, Frontend and Screens covered every area, so they're split by area under the same headings, and each file that has a part of them repeats the section's opening line.
- **The words didn't change.** A script copied the text by line range and checked that every line of the old spec went to exactly one place. Requirement IDs and concern numbers are the same. These changed only because what they pointed at moved: the opening paragraph, now about the summary and the area files; links between sections, now between files; QA4's "the visual design below", now a link; "this file wins" over the mockup, now "the spec wins"; the repo layout's line for `docs/`; and the reviewer's reading list under Subagents. The "Part 1" and "Part 2" headings are gone, and Part 1's one line, that the list under Not in Accountable yet applies throughout, is in the Areas section.
- `AGENTS.md` says to read `docs/spec.md` first, then only the area files the change touches, and to update the area files a change affects on the same branch, and `docs/spec.md` too when the summary or the index changes.
- `docs/REVIEW.md`'s two spec passes cover the area files: the change matches the spec and keeps the area files it affects up to date, and any code that no file of the spec describes is flagged, searching every area file.
- The reviewer and ui-check subagents now read the area files, and `docs/TECH_STACK.md` points to Libraries in `docs/specs/architecture.md`.
- Code comments that cite the spec by section, such as "spec, Backend rules" in `rules.py`, still find it by its heading, so they're left as they are.

## Sign-in, search and a user menu (the `multi-user` branch)

- **Spec and plan written.** The spec describes Accountable as it will be once `docs/changes/multi-user/intent.md` is built and merged. The build follows `docs/changes/multi-user/plan.md`, phase by phase (below). The project owner commits.
- **The plan** (`docs/changes/multi-user/plan.md`) builds it in three phases: sign-in and the database, then search, then the user menu. It splits the files into eight parts, A to H, so no two agents edit the same file. It fixes the stand-in people (Robin Voss, Tess Marsh, and any other email with no display name) and makes the case for the four new libraries. It lists the risks and the tests that prove each success criterion.
  - Measured before planning: the backend's large-seed test takes 1.61s, over the new one-second limit, and the slowest frontend test 942ms without coverage. Phase 1 speeds them up before turning the limit on.
  - The team's time zone for `TZ` in `render.yaml` (concern 23) is `Europe/London`, decided during the build.
  - A new area file, `docs/specs/people.md`: signing in (SI1 to SI6), who added and changed each record (PE1 to PE3), the mode switch, the token check, the stand-in sign-in and the sign-in screen.
  - `shell.md`: the theme as Light, Dark or System in the menu (SH7), the top bar (SH8), its search (SH9) and the menu (SH10). The toggle at the foot of the rail is gone.
  - `running.md`: who added the sample data (SD8), the built app with `npm start`, its settings, Render, migrations on every start and adding people (RN7 to RN11), the new commands, `render.yaml` and serving the built frontend.
  - `records.md` (RP5), `activities.md` (AC2), `dashboard.md` (DB6, DB7) and `quality.md` (PF1, QA1) show who added what and allow for Supabase.
  - `data.md`, `security.md` and `architecture.md` describe Postgres alongside SQLite, the `people` table, the `created_by` and `updated_by` columns, the new routes, the token check and the two ways Accountable runs. `checks.md` adds the tests, the one-second limit on unit tests and ui-check's sign-in. `visual-design.md` adds the initials, the words and where the app now differs from the mockup.
  - Concerns 7 to 10 and 14 to 16 are updated, and 20 to 28 are new: Supabase and the internet, Render's sleep, the last save winning, one time zone, removed people, sign-ups, the stand-in, the sample data on Supabase and Postgres being tried only by hand.
- **Questions raised before the plan:** the team's time zone for `TZ` is decided (`Europe/London`), and the plan makes the case for the four new libraries (Supabase's JavaScript client, psycopg, Alembic and PyJWT). Still for the project owner to confirm: System as the default theme, where Light was; `/api/health` and `/api/config` staying open; and how the team clears the sample data on Supabase before real use (concern 27).
- `docs/TECH_STACK.md` now describes the stack with this change: the two ways to run, Supabase, Postgres, the migrations, Render and the new commands.

### Phase 1: sign-in and the database

Built, and `npm run check` passes (see the gate below). What it adds:

- **Two ways to run.** `npm run dev` runs in local mode (`ACCOUNTABLE_MODE=local`): SQLite and the stand-in sign-in. `npm start` runs the built app on 127.0.0.1:8080 against Supabase, with the settings from `.env`, as Render will (`render.yaml`, with `TZ` set to `Europe/London`). Without local mode the backend needs `DATABASE_URL`, `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY`, and names the one that's missing.
- **Migrations.** Alembic brings the tables up to date on every start, on SQLite and Postgres alike. `0001` is the MVP's tables exactly, and a database made before migrations is stamped at it, so local data is kept: foreign keys are off while a migration runs, then checked. `0002` adds `people` and who added and changed each record. A new database gets the sample data, and on Postgres the id sequences are moved past it.
- **Signing in.** Every API route but `/api/health` and `/api/config` needs a token. In the built app it's Supabase's access token, checked against the project's published keys (ES256 or RS256), its expiry, audience and issuer. In local mode it's `local:` and the email, which the built app refuses. The frontend shows the sign-in screen until there's a session and keeps the address; a 401 ends the session with "Your session has ended. Sign in again." and drops the cached data. The build leaves the stand-in out, and `vite.config.ts` fails any build that contains it.
- **Who added it.** Every route and rule records the signed-in person: automatic entries, a win that makes the contact a customer, and drags on the board included; a delete records no one. Record pages end their details with Added and Last changed, and timelines and Recent activity name who added each entry. The sample data shows "Sample data".
- **Tests.** Every unit test must run in under a second (pytest fails a slower one, and Vitest's `testTimeout` is 1,000ms), unless `CI` is set, where CI's slower machine gets 5 seconds in Vitest. To get there, every test types with no delay between keys, the tooltip test fakes Radix's delay, Vitest uses 30% of the cores (from phase 2), and the backend's tests copy one migrated database rather than migrating each. The slowest take under 0.6s under coverage: the first test in each of the dashboard's test files, which draws the charts for the first time, and `test_openapi`, since cut to 0.27s (see "Improving the harness again" below). A computer busy with other work can push them over a second, as happened twice during the build, when the whole pytest step ran at half speed: run the check again when it's quieter. New: `test_config`, `test_migrations`, `test_app`, `test_auth` (tokens signed with a key pair made in the test), `test_people`, `test_who_added`, `test_signed_in_routes` (every route found in the API's own description), the session and sign-in screen's tests against a stand-in for Supabase's client, and the end-to-end `11-sign-in` and `13-people`, with the sign-in screen added to `07-screens` and `09-console`.
- **Two end-to-end tests fixed that failed before this change**, on today's date, on the committed code too: `03`'s organization page test read a figure that a deal in the list happened to share, so it now reads each figure beside its label; and `07`'s rail test jumped the pointer in one move, which left Radix's tooltip open, so it now moves in steps.
- **Where the build departs from the plan**, now noted in `plan.md`: `api/mutations.ts` and `api/activities.ts` changed though no part listed them; deletes take no person; `useSession()` also gives what the sign-in screen starts filled in with; the stand-in refuses text without an `@`; Supabase's sign-out ends this browser's session only; `render.yaml` starts uvicorn from the build's virtual environment on Render's own Python.

**The rest of the gate is by hand**, and only a person can do it:

1. Set up Supabase (see "Set up Supabase" above), add yourself as a person, and fill in `.env`.
2. `npm start`. The first start migrates Supabase and loads the sample data.
3. Sign in as yourself. A wrong password should say "That email and password don't match."
4. Add an organization straight away: it saving proves the id sequences moved past the sample data (Risk 2).
5. Change a record, and check its page shows your name under Last changed. Stop with Ctrl+C, run `npm start` again, and check the data is still there.

### Phase 2: search

Built, and `npm run check` passes: on its run every part passed but pytest, where `test_openapi` took 1.54s while the whole step ran at half speed, and pytest on its own then passed three times with that test at 0.57s. What it adds:

- **The top bar** (SH8) runs across every screen beside the rail, and stays put while the page scrolls under it. The page's own padding is 8px at the top now, under the bar.
- **The search** (SH9). `GET /api/search?q=` finds up to 5 organizations, contacts and deals whose name holds the text, ignoring case, accented letters included; names that start with it come first, then A to Z; `%` and `_` match literally, and blank text finds nothing. The box asks 200ms after the last key, shows Organizations, Contacts and Deals with each result's detail, leaves out an empty group, and says `No matches for "acme"`. A click, or the arrow keys and Enter, opens the record and clears the box; Escape closes the results. The first result is picked each time they open.
- **Built differently from the plan**, now noted in `plan.md` and the shell spec: the box is a plain input inside cmdk's `Command`, since cmdk's own input always says its list is open; the last answer stays on screen while the next one loads, and an older answer never replaces a newer one; the list scrolls only in a window too short for all 15 results, since axe counts only Tab stops in a scrolling list. `fakeApi` can hold an answer back. Vitest runs on 30% of the cores: on this computer, with other programs open, half of them pushed the dashboard's first tests over a second, and fewer workers made the whole run faster too.
- **Tests.** `test_search` (8), `search.test`, `TopSearch.test` (12) and a top bar test in `Shell.test`; the end-to-end `12-search`, the results in `07-screens` and `09-console` in both modes, and the top bar's search in `08-speed` (262ms with the large data). `03` and `04` find the pickers' search box by its exact placeholder, since the top bar's holds the same words.

### Phase 3: the user menu

Built. Its first gate run failed four axe scans, fixed below; the final run is under "Finish". What it adds:

- **The menu** (SH10). Your initials sit at the right of the top bar, in a 36px Marigold circle: RV for Robin Voss, TM for Tess Marsh, and S for sam@example.com, who has no display name. The button is named after you, with your name as its tooltip. The menu shows your name and email (the email once, for a person without a display name), the theme, and Sign out. It's Radix's dropdown menu, so it's modal: the page behind it is hidden from screen readers and Tab stays in the menu.
- **The theme** (SH7) is Light, Dark or System. A new browser, or one holding any other value, starts on System, which follows the device and switches as soon as the device does, on the sign-in screen too. A choice switches at once, and the menu stays open. The script in `index.html` handles System before the first paint, so neither a dark device nor a Dark choice flashes light. If the browser won't store the choice, it holds until a reload. The toggle at the foot of the rail is gone.
- **Sign out** shows the sign-in screen in every open tab and drops the cached data, so the next person to sign in sees nothing of the last one's.
- **Built differently from the plan**, now noted in `plan.md`:
  - `main.tsx` starts System following the device.
  - The initials are an image named after you inside the button, as an avatar is. With your name as the button's own label, axe found its visible text, "RV", missing from its name (WCAG 2.5.3) on every screen, in four scans the open-menu test had missed, since it scans only the menu.
  - `09`'s axe scans only the open menu, as it already did an open dialog, since the page behind the modal menu is hidden and out of Tab's reach; the test checks Tab stays in the menu.
  - `07`'s rail test hovers a second section where it hovered the toggle.
  - ui-check switches the theme in the menu, and signs out and in again to see the sign-in screen in the other theme.
  - The initials are weight 600, as `visual-design.md` sets.
- **ui-check**, against the dev servers on a scratch copy of the sample data: nothing off-brand. It found Recent activity breaking a name between its words after a long time, such as "Dec 13, 2026 at 12:46 PM · Sample" then "data" on the next line; the name now keeps to one box and moves under the time when there's no room (a test in `13-people`). Its other reports didn't hold up when measured: the space before the dot in a timeline is there (2.6px, as on the dashboard now), and the menu works with real keys. The tables cutting emails and industries short is how they were before this change.
- **Tests.** `initials.test` (6), `theme.test` (6, rewritten), `UserMenu.test` (6), and the initials in `Shell.test`; the end-to-end `10-dark-mode`, rewritten for the menu and System, Sign out in `11-sign-in`, the initials and Recent activity's names in `13-people`, and the open menu in `07-screens` and `09-console` in both modes.

### Finish: the final review

`npm run check` passes after the fixes below, every part on the first run: Vitest 642 tests, pytest 336, Playwright 82, with coverage over 80%. It's phase 3's gate too. The project owner commits.

- **The spec and plan read against the code**, sentence by sentence: `checks.md`'s CI limit and `11-sign-in` line, and the initials' weight, were out of step and are fixed. `docs/TECH_STACK.md` now describes this change's stack.
- **The reviewer subagent's findings**, fixed with a test that failed first:
  - **Critical: Supabase's Data API could read and write every table with the public key**, getting round signing in. Migration `0003` switches on row level security on every table on Postgres, with no policies, so the Data API finds nothing, while the backend, which owns the tables, isn't restricted. A test checks every table, so a new one can't be missed (concern 29). Step 4 of "Set up Supabase" checks it by hand.
  - A clock even a second behind Supabase's refused every sign-in: the token check now allows 30 seconds either way.
  - A moment's trouble at Supabase signed people out: keys that can't be fetched are now a 503, "Accountable can't reach its sign-in service. Try again in a minute.", and so is a token Supabase couldn't renew, which used to go out as no token at all.
  - The spec now describes the build's guard against the stand-in, this file has phase 3, and the stale lines above are gone. Also: `running.md` says `npm start` stops when port 8080 is taken, and step 3 above says to URL-encode the database password.
- **Left for later** (minor, not fixed):
  - An interrupted first start on Supabase leaves it migrated but empty for good, since the sample data loads after the migrations commit.
  - While `GET /api/me` fails, the menu, with Sign out, doesn't show until the window is focused again.
  - FastAPI's `/docs`, `/redoc` and `/openapi.json` answer anyone at the onrender.com address: the API's description, no data.
  - `test_an_unchanged_person_isnt_written_again` can't fail, since the clock is frozen.
- **Improving the harness** (`docs/IMPROVE.md`). The person corrected nothing on this change, and the Stop hook blocked nothing. What went wrong more than once, with the correction now in AGENTS.md:
  - a unit test failed only the one-second limit on a busy computer (twice): run that part again on its own before changing the test;
  - axe found a problem the top bar caused only in `09`'s scan of the whole page, after the new piece's own tests had passed (twice): run `09` when changing what every screen shows;
  - the `.env` hook stopped shell commands that only wrote about `.env` into docs (three times): change such files with the Edit or Write tool.

  The review's Critical, the open Data API, is now caught by a test of every table. `docs/IMPROVE.md` now says how to find hook blocks and the person's answers in the transcripts.
- **A second ui-check, after the finish,** of every page signed in, in both modes at 1520×1000. It found two problems this change caused, both now fixed, each with an end-to-end test that failed first. `npm run check` then passed every part on the first run, with Playwright at 83 tests:
  - The sign-in panel had the cards' shadow, but panels have none (`visual-design.md`). `SignIn.module.css` drops it, and `07-screens` checks it in both modes.
  - The dot between a name and its date or time read as jammed, as in "8:22 PM·Sample data", in Recent activity, timelines and the details' Added and Last changed rows. Phase 3 set this aside because the space was there. Measured again, the space is 2.4px and the dot 1.2px at 12px in Instrument Sans, too little to read beside the mono time. The new `components/Dot.tsx` gives the dot 0.2em of its own on each side, so with the space there's about 5px either side of it. A new test in `13-people` measures at least 4px either side in all three places. `people.md` and `plan.md` now say so.
  - Its other two findings were already there before this change, so they're left alone. The Organizations and Contacts tables cut long industries and emails short with an ellipsis. "Page not found" ends with a text link, while a missing record's page ends with a button.
- **`test_openapi` over the one-second limit again**, after that work: 1.60s in the Stop hook's `npm run check:quick`, then 1.67s in one of four runs of pytest. Every other test passed each time. The two failing runs took 61s and 73s against 31s to 51s for passing ones, with the dev servers and a browser running and Windows compressing memory. `npm run check:quick` then passed every part, with pytest at 41s. Measured: on its own the test takes 0.10s, or 0.58s under coverage, since coverage's tracer makes FastAPI's 770 field adapters (`app.openapi()` builds them every time) about five times slower. Coverage's lighter `sysmon` core can't measure branches on Python 3.12. No way was found then to make the test faster within the rules. It's since down to 0.27s: see "Improving the harness again" below.
- **A second review, after the finish** (reviewer subagent, branch against main, style left out). It marked nothing Important. Its firm finding and one of its two unconfirmed ones are dealt with, each with a test that failed first. `npm run check` then passed every part on the first run: Vitest 647 tests, pytest 337, Playwright 83.
  - **Tokens naming made-up keys could make the backend fetch Supabase's keys on every request**, it said. Not so on the PyJWT that's installed: 2.15 waits 30 seconds after a fetch before a key it doesn't know can fetch again. Against a real key server, 200 such tokens fetched nothing more. Our test missed the wait because it faked PyJWT's fetch, which also skipped the wait's bookkeeping. `auth.py` now sets the wait itself (`KEYS_COOLDOWN`). `test_auth.py` fakes the network instead, and a new test sends three made-up keys and expects one fetch. With the wait set to 0, it counts 4. `people.md` says so.
  - **A renewal Supabase refused showed the sign-in screen without SI5's message**: confirmed with Supabase's real client, the network faked. For a removed person whose token has run out, the client ends the session itself. The screen came without "Your session has ended. Sign in again.", and a request then failed with "can't reach its sign-in service". Now only a renewal with no answer fails the request that way. When the client ends the session itself, the sign-in screen shows SI5's message. That also covers a session the client ends as it starts, before anything listens. Signing out in any tab still shows none, told apart by `accountable-signed-out` in local storage. This was checked against the real client for a refusal on opening, a refusal in an open tab, Supabase out of reach and signing out, with a throwaway test now deleted.
  - **Render's health check refused by the host check** (the reviewer gave it 30%): probably not. Render's forum threads report its health check addressed to `localhost:10000`, and the host check drops the port and allows `localhost`. The threads themselves couldn't be read, only their titles, so the first deploy settles it.
- **Improving the harness again, after the second review** (`docs/IMPROVE.md`, 2026-12-04). This counts what happened since the first round above, from the change's Claude Code sessions and their subagents' transcripts.
  - **The second review:**
    - Its firm finding wasn't real, and one of its two unconfirmed ones was. Both came from stand-ins for libraries:
      - `test_auth.py` faked PyJWT's fetch above its 30-second wait, so the wait looked missing.
      - The session tests' stand-in for Supabase's client never ended a session itself, which the real client does when Supabase refuses to renew it.
    - It also left out the `plan.md` and `STANDARDS.md` passes and said so. The person had asked it to skip style.
  - **What the person corrected:**
    - After the second ui-check, I offered to fix all four findings without saying which ones this change caused.
    - The person answered "yes... fix it" and stopped me twice while I traced only the dot. They then asked for "the problems ui-check found that this change caused".
    - The dot was one of them. Phase 3 had set it aside because the space measured as there, though it read as jammed.
  - **The person's answers:**
    - Supabase Auth's leaked password protection stays off, Supabase's default ("no keep it default.").
    - Each of the intent's three questions got the recommended option.
  - **What the checks caught:**
    - The Stop hook blocked once, during the second review: pytest, with `test_openapi` at 1.60s.
    - The same test went over a second in one of four reruns too, and once at phase 2's gate.
    - Every other failed run was a test written first, failing as it should.
    - CI hasn't run, since the branch isn't pushed.
  - **Hooks that blocked something harmless:**
    - The reviewer's hook stopped `sed -n 150,200p` and `sed -n 85,125p`, once in each review. Both only read.
    - The `.env` hook blocked two more shell commands that only wrote about `.env`, after `AGENTS.md`'s rule. One edited IMPROVE.md 14 seconds after the rule was written. One wrote this round's test of the reviewer's hook. The Edit tool did both next.
    - Claude Code's own auto mode once refused an append to a progress note in `.superpowers/`, which git ignores. It isn't one of this project's hooks.
  - **Happened twice or more, now dealt with:**
    - **Stand-ins that don't behave like the library** (twice). The Testing section of `AGENTS.md` now says to fake what's beneath a library, such as the network. Where that can't be done, the stand-in does what the library's source shows, on failure too. `docs/REVIEW.md`'s Bugs pass now says to check what a library does in its own source, not in a test's stand-in.
    - **The reviewer's hook blocked `sed -n`** (twice).
      - It now lets `sed` print lines: `p` and `q` at line numbers, `$` or `/patterns/`, with options such as `-n`, `-e` and `-E`.
      - It still blocks `-i`, `-f`, `w`, `r`, `e`, `s` and anything else, and `.env` as before.
      - `scripts/reviewer-read-only.test.mjs` tests it by running the hook as Claude Code does. Its tests that let sed print failed before the change. Its earlier 91 cases were a throwaway, so the hook had no test that stayed.
      - The reviewer's instructions and `checks.md` say so.
    - **`test_openapi` over the one-second limit** (three times). As `AGENTS.md` says for a test that's slow again, it's faster now.
      - Coverage pauses while FastAPI's own `openapi()` builds the description. No code of ours runs there, and FastAPI's own code ran five times slower under the tracer.
      - The test takes 0.27s under coverage, down from 0.6s.
      - Coverage counts the same 1,831 statements and 306 branches, missing the same 21 and 23.
      - It still fails on a stale `openapi.json`.
    - **The `.env` hook stopping shell commands that write about `.env`** (five times on this change, twice since the rule): left as it is. The hook can't tell a script that writes about `.env` from one that writes to it, and the Edit tool is a step away.
  - **Once so far, so not yet a rule:**
    - offering findings to fix without saying which ones the change caused;
    - setting a finding aside because a measure said it was fine when it looked wrong;
    - a review that left out two passes.
  - `docs/IMPROVE.md` now names the subagents' transcripts, how to find blocks by `PreToolUse` hooks, and a date for each round.
  - **Found by this round's `npm run check`, not fixed: a sort can be undone by the search box.**
    - `02-tables`' contacts test failed once: 82 of 83 passed, in 7.6 minutes against about 5 on a quiet computer. The test clears the search, then clicks Name at once. The address and the heading turned to descending, but the rows stayed ascending.
    - The trace shows the cause. Clicking a heading navigates at once, but React Router 8.5.3 draws the new address in a `startTransition`. `setSearchParams` builds on the address of the render that made it (`useSearchParams` in its `lib/dom/lib.js`).
    - So when the search box's 200ms timer fires before that draw, its `setQuery` writes back the address from before the click: no search, ascending.
    - A person could meet it too: a heading clicked within 200ms of the last key, on a busy computer.
    - It's in the MVP's `useTableParams.ts` and `SearchBox.tsx`, which this change doesn't touch, so it's left for a change of its own. `useTableParams` could build on the last address it wrote until the new one is drawn, with a unit test that calls a stale `setQuery` after `sortBy`.
  - **The checks after this round:**
    - `npm run check` passed every part but the end-to-end tests, with Vitest 647, pytest 337 and the scripts' tests 15, 2 skipped on Windows. The end-to-end tests had the one failure above.
    - Run again on their own (`npx playwright test`), all 83 passed.
    - While that rerun ran in the background, the Stop hook ran `npm run check:quick` beside it. The hook only skips for runs of `npm test` and the checks, which mark themselves, and a bare `npx playwright test` doesn't. Its Vitest part failed once, the menu's first test taking 1,029ms. Vitest on its own then passed all 647.
    - Once so far, so not yet a rule or a change to the hook: a bare `npx playwright test` left in the background isn't seen by the Stop hook.
- **For the project owner to decide:** a person can change their own display name through Supabase's client, so could show as a colleague (PE1 keeps names in user metadata, which its user can edit; `app_metadata` is admin-only).

**Still by hand**, and only a person can do it:

1. Phase 1's five steps above, with `npm start` against Supabase, now with the search and the menu, plus step 4 of "Set up Supabase": the Data API must find nothing.
2. Sign out, then sign in as someone else: none of the last person's data shows.
3. In Chrome under `npm run dev`, with the console open, every screen by eye in both themes, the sign-in screen included; the search and the menu with the keyboard; and on System, switch Windows between light and dark (Settings, Personalization, Colors) and watch Accountable follow.
4. Once merged and deployed: on the onrender.com address, sign in, make a change and see your name on it, and open it again after it has slept.

### After the finish: the independent review's Important findings

`docs/INDEPENDENT_REVIEW.md` found twelve Important problems. All are fixed, and each fix but `render.yaml`'s has tests. For findings 2, 4 and 9, and the install check's line endings, the new tests were also run without the fix and failed. The spec and `plan.md` now describe the fixes, and the plan notes each departure.

1. **Two starts at once could erase records.** `upgrade` now decides whether the database is new again under the write lock. It fills a new one with the sample data in the same transaction as its migrations (`seed.fill`). A start that waited for another's leaves the data alone. A start cut short leaves no tables, so the next start fills them. This also fixes the first "left for later" item above.
2. **A key Supabase revoked was trusted for good.** PyJWT's cache of single keys is gone. The key set is kept for 5 minutes (`KEYS_LIFESPAN`).
3. **`PYTHON_VERSION` was `3.12`, which Render refuses.** It's gone from `render.yaml`, so Render takes 3.12's latest patch from `.python-version`. Not tried on Render yet: the first deploy will show it.
4. **A 401 or a failed save from before a sign-out reached the next person.** `api/client.ts` now has `startSignIn`, and a request's 401 ends only the sign-in it went out under. A change also keeps the sign-in it started under. It drops its rollback, message and refetch if it answers under another.
5. **Full storage left the browser signed in after Sign out.** The marker is now best-effort, and the tab remembers its own sign-out in memory.
6. **An existing install didn't get `@supabase/supabase-js`.** `npm run dev` now installs unless `package-lock.json` is the one it last installed from, line endings aside (`scripts/installed.mjs`). This was checked by hand in a temporary worktree. `npm ci` from `main` left no `@supabase`. With this branch's package files, `dev.mjs --install-only` installed it, and a second run installed nothing.
7. **With `/api/me` failing, Sign out was gone.** A person icon named "Your account" takes the initials' place, and `useMe` asks again every 10 seconds until it answers. This also fixes the second "left for later" item above.
8. **A changed name waited up to an hour for the next renewal.** The token kept from the last visit is renewed as Accountable opens. Requests wait up to 5 seconds for it, then go with the kept token.
9. **A record deleted while its page was read gave a 500.** Each detail route reads the record and both names in one query (`auth.with_who`).
10. **An activity logged from another time zone was stored an hour or more out.** This takes another route from the review's suggestion: everything already shows and edits in the team's time (concern 23), so the form keeps doing that. It starts at the team's now, using `utc_offset` from `GET /api/config`. The backend stores any time sent with an offset as the team's time it names (`clock.team_time`). Showing each person their own browser's time would change every timeline and form, which is a decision for the project owner, not a review fix.
11. **FastAPI's `/docs`, `/redoc` and `/openapi.json` were served in the built app.** They're off outside local mode, so they show the sign-in screen. This also fixes the third "left for later" item above.
12. **A Supabase outage on reload showed the password form.** The session now says `unreachable`, and a notice, "Accountable can't reach its sign-in service", covers the page until Supabase answers. The session's tests now run Supabase's own client over a faked network (`src/test/fakeSupabase.ts`), as the review asked.

`npm run check` passes every part: Vitest 657 tests, pytest 350, the scripts' tests 20 (2 skipped on Windows) and Playwright 83, with unit test coverage of 99.5% of the frontend's statements and 98% of the backend's. The run before failed only on ruff's import order in `test_who_added.py` and two ty errors: FastAPI's documentation settings passed as a spread dict, and an offset that could be None in `test_people.py`. All three are fixed. After that, the Stop hook's `npm run check:quick` failed once on time alone: `test_a_postgres_url_gets_psycopg_and_a_ping`, which this work didn't touch, took 3.30s. Run again on its own, pytest passed all 350, that test taking 0.16s. Since `npm run dev` now runs `npm install` once on an install it has no record of, git may show `package-lock.json` as changed. Only its line endings differ, and git's diff is empty.

Not fixed: the review's non-blocking test finding, that `test_an_unchanged_person_isnt_written_again` can't fail because the clock is frozen. It's the fourth "left for later" item above.

To check by hand once deployed: the Python version in Render's build log (3). Then, after the token has run out (an hour after the last visit), block the Supabase project's address in Chrome DevTools' network request blocking and reload: the notice should show in place of the sign-in screen, and go once the block is lifted (12).

## Next

- **The hand check (criterion 9).** Passing tests isn't enough: before the MVP is called done, a person uses it in Chrome the way a salesperson would, with the console open, following the 12 steps under "The hand check" in `docs/changes/mvp/plan.md`, and checks each screen by eye against mockup 4 and the spec.
- **The dark-mode hand check.** In Chrome with the console open: the browser's own date picker and select lists in dark mode, "Accountable has stopped" with the backend really stopped, and each screen by eye in both modes (see Dark mode, Phase 5).
