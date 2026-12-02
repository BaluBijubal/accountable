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

On GitHub, every push to any branch runs gitleaks, then `npm run check`, on Linux. If the run fails, its page has the Playwright report to download, under Artifacts.

After a change to the API, run `npm run types` to regenerate `frontend/openapi.json` and the frontend's types; `test_openapi.py` fails until you do.

### Reset the data

```
npm run seed
```

This says how many of each record it will delete, and asks you to type `yes`. It works while the app is running; refresh the browser afterwards. `npm run seed -- --yes` skips the question, and `npm run seed -- --large` loads 3,000 organizations, contacts and deals for speed checks.

### Back it up

Everything lives in one file, `data/accountable.db`. To back it up, stop Accountable (Ctrl+C) and copy `data/accountable.db` somewhere safe. To restore, stop Accountable and copy it back. Git ignores the whole `data/` folder, so a copy left there isn't committed either.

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

- **Intent and spec written. Nothing is built yet.** `docs/changes/dark-mode/intent.md` holds the answers to three questions: the toggle sits at the foot of the rail, the browser remembers the choice, and axe and the console checks run in both modes. `docs/spec.md` now describes dark mode as it will be once merged (SH7, concerns 16 to 19, the Color tokens and Dark mode sections), so until it's built, the spec and the app disagree on purpose.
- **Plan written:** `docs/changes/dark-mode/plan.md`, in six phases. Phase 0 records light mode to the pixel. Phase 1 turns every color into a token, with no visible change. Phase 2 adds the dark values and the switch underneath, Phase 3 the toggle, Phase 4 the end-to-end tests in both modes, and Phase 5 the screenshots and the hand check. No code yet.
- The dark values were worked out for contrast with a script, from the brand's dark surfaces (page `#04232E`, black panels, Sea Mist text). Nobody has seen them on screen yet.
- Today the frontend has 73 raw colors in 20 files outside `tokens.css`: `lib/stages.ts`, the mark, four dashboard chart files and 14 CSS files, including the select's arrow. The spec says components never use raw hex values. Dark mode needs every one of them moved into a token.

## Next

- **The hand check (criterion 9).** Passing tests isn't enough: before the MVP is called done, a person uses it in Chrome the way a salesperson would, with the console open, following the 12 steps under "The hand check" in `docs/changes/mvp/plan.md`, and checks each screen by eye against mockup 4 and the spec.
