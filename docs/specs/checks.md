# Spec: Checks and tests

One area of Accountable's spec. [`docs/spec.md`](../spec.md) has the summary, the terms and the [index of areas](../spec.md#areas).

## Design

### Checks

`npm run check` runs every check below, then the tests, and fails if any of them fails. `npm run check:quick` leaves out the end-to-end tests.

| Check | What it holds the code to |
|---|---|
| Prettier | The formatting of the frontend, the end-to-end tests, the scripts, the hooks and the CI workflow: single quotes, 120 characters a line. `.prettierignore` leaves out the two generated API files. |
| ESLint | The recommended rules of `@eslint/js`, `typescript-eslint`, React Hooks and `jsx-a11y` (accessibility). A warning fails too. |
| ruff format, ruff check | The backend's formatting (120 characters a line) and ruff's default rules. |
| Complexity | At most 15 per function: ESLint's `complexity` and ruff's C901. |
| tsc, ty | The frontend's and the backend's types. A ty warning fails too. |
| gitleaks | No secrets in any commit or in the files on disk, by gitleaks' own rules. Only the git-ignored `.env` may hold one. gitleaks' defaults skip installed Python packages by their Mac and Linux path, so `.gitleaks.toml` skips them by their Windows path too. |
| Tests | Every part of `npm test`, with at least 80% unit test coverage (see [Testing](#testing)). |

`npm run format` fixes what Prettier and ruff format find. The rest needs fixing by hand: a check is never quieted with a disable comment, an ignored file or a weaker rule.

#### Hooks

Three hooks run checks without being asked:

- **Before each commit**, lefthook (`lefthook.yml`) formats the staged files with Prettier and ruff format and stages the result. Then it runs ESLint and ruff check on the staged files, tsc and ty, and gitleaks on the staged changes, and the commit fails if any of them fails. A check whose kind of file isn't staged is skipped, and the tests are left to `npm run check`, so a commit takes about 10 seconds. `npm install` installs the hook, through the `prepare` script.
- **When Claude Code finishes a turn**, `.claude/hooks/check-on-stop.mjs` runs `npm run check:quick`. If it fails, Claude is sent back with the failing parts' output, once: when Claude stops again, Claude Code marks the stop as a second one (`stop_hook_active`), and the hook lets it stop whatever the checks say, so it can't loop. The full output is kept in `node_modules/.cache/check-on-stop/`. It never runs beside another run: while `npm test` or a check is running, such as an `npm run check` left in the background, it lets Claude stop and shows a message that it skipped, since two Vitest runs refuse to share the coverage folder and a second run would slow the end-to-end tests. Such a turn ends with nothing checked by the hook, so it's on Claude to read that run's summary when it ends and fix what failed (`AGENTS.md` says so). Each run keeps a file named after its process id in `node_modules/.cache/check-runs/` (`scripts/parts.mjs`). It writes the file before it installs anything, rewrites it every 30 seconds however long a part takes, and removes it when it ends, Ctrl+C included. The hook ignores a file whose process has ended or that hasn't been rewritten for 2 minutes: a killed run stops rewriting its file, so it's noticed within 2 minutes even when Windows gives its process id to another program. `scripts/parts.test.mjs` tests all of this, the hook's skip included, though Ctrl+C only on Mac and Linux.
- **Before Claude Code changes a file**, `.claude/hooks/protect-env.mjs` blocks any edit to a file named `.env`: by the file tools, by the path they're given or the file it links to, and by a shell command that names `.env` and could write it, through a redirect or a command that writes, copies, moves or deletes files. The shell check is a pattern match on the command line, so it can't see a program that writes `.env` without naming it.

#### Subagents

Two Claude Code subagents, in `.claude/agents/`, each run on Sonnet. Each file sets the tools the subagent may use and a PreToolUse hook of its own, which runs only while that subagent works. Claude Code skips a subagent's hooks until the folder is trusted.

- **reviewer** reviews the changes on a branch, a commit or a range against `docs/REVIEW.md`, after reading `AGENTS.md`, `docs/spec.md` and the area files the change touches, `docs/STANDARDS.md` and the change's own folder. It reports its findings by severity: Important (as `docs/REVIEW.md` defines it), Should fix, then at most five nits, followed by a line for each pass and what it couldn't check. It never changes anything.
  - Its tools are Read, Grep, Glob and Bash, with no tool that edits.
  - Claude Code can't limit Bash to some commands, so `.claude/hooks/reviewer-read-only.mjs` reads each command line before it runs. It splits the line into commands and words the way a shell does, quotes included, and blocks it unless every command in it reads: git's reading subcommands (such as `diff`, `log`, `show`, `status`, `grep`, `blame`, `merge-base`, and `branch` to list), `grep` on named files, `find` without `-exec` or `-delete`, `sed` that only prints lines (its `p` and `q` commands at line numbers, `$` or `/patterns/`, as in `sed -n 85,125p`, with no `-i` or `-f`), and text tools such as `cat`, `head`, `wc`, `sort` and `diff`. It also blocks a redirect into a file (`2>&1` and `>/dev/null` are allowed), a command run inside the line (`$(…)` or a backtick), git's `--output`, and anything that could read `.env`: naming it to a command other than git, a pattern such as `.e*`, `grep -r` (`git grep` and the Grep tool skip ignored files), and git's `--no-index`. Git reads only what it tracks, so `git grep ".env"` still searches the code for the name. A blocked command is refused with the reason and the list of what's allowed. Anything the hook doesn't recognise is blocked, and it's a guard against mistakes, not a sandbox.
- **ui-check** checks the running app in the browser with the Playwright MCP server (`.mcp.json`). It checks the sign-in screen first, then signs in with the stand-in, whose form starts filled in, so one click does it (SI6). It opens each page, or the ones it's asked about, and the menu, at 1520×1000 in light and dark mode, switching the theme in the menu, takes a screenshot of each and checks it against the brand skill (preloaded) and this spec. Then it reports what's broken, off-brand or not as the spec says, with each screenshot's path. It doesn't start the app: if `npm run dev` isn't running, it says so and stops. It only ever checks local mode, so it never touches Supabase.
  - Its tools are Read, Grep, Glob and the Playwright server's tools, less those that type, fill in forms, drag, upload files or run code outside the page. Since it can't type, it doesn't check search results; `07-screens` takes a picture of them. The local data may hold real work, so it only opens dialogs and menus and closes them, and never saves, deletes or moves a record.
  - `.claude/hooks/ui-check-files.mjs` blocks any Playwright tool whose `filename` falls outside `.playwright-mcp/`, which git ignores. The server resolves a relative name against the project, so without it a screenshot named `dashboard.png` would land in the project root, and a result could overwrite code.

#### CI

On GitHub, `.github/workflows/ci.yml` runs one job, `check`, on every push to any branch, on GitHub's Ubuntu runner. It needs no secrets, since no test reaches Supabase, and its token can only read the repo. Render waits for it to pass before it deploys `main` (RN9).

1. It checks out every commit and runs `scripts/gitleaks.mjs` with the runner's own Node, so a leaked secret anywhere in the history or the files fails the run before anything is installed.
2. It installs Node 26 and the latest uv. `astral-sh/setup-uv` has no major version tags, so the workflow names a release (`v10.4.1`).
3. `npm ci` and `uv sync --locked` install the packages exactly as locked, and fail if `package-lock.json` or `uv.lock` is out of date.
4. `npm run check:quick` runs every check and test but the end-to-end tests. It runs gitleaks again, which takes a few seconds.

The end-to-end tests run only on your own computer, in `npm run check`, so a run that passes on GitHub says nothing about them.

### Testing

The tests run in local mode and use their own database, in a temporary folder, chosen through `ACCOUNTABLE_DB`. The end-to-end tests start their own servers on other ports (8001 and 5174), so they never touch your data and can run while `npm run dev` is running. Playwright uses the installed Chrome (`channel: "chrome"`), one worker, and a 1520×1000 window.

No test reads `.env` or reaches Supabase, so they pass the same with or without the settings in `.env`, and CI needs no secrets. The tests of the built app's sign-in give the backend its settings themselves, and sign their tokens with a key pair made for the test. They fake the network where Supabase's keys list would come from, so PyJWT's own client keeps and fetches the keys as it would. The frontend's tests run Supabase's own client too, with only its network faked (`src/test/fakeSupabase.ts`): it answers the password and refresh-token grants and sign-out, gives no answer or a 503 for an outage, and refuses a renewal as Supabase does for a person removed there.

Every unit test runs in under a second on the development computer, since CI's machine is much slower. Vitest's `testTimeout` and a hook in `backend/tests/conftest.py` fail a unit test that takes a second or more. On CI, where `CI` is set, pytest leaves the limit out and Vitest allows 5 seconds.

- **Backend unit tests (pytest):** the clock is fixed at Tuesday, Dec 1, 2026, 10:00 AM.
  - every stage rule, including entries, customers, furthest stage, close dates and probabilities;
  - positions and renumbering;
  - changing a deal's organization and main contact;
  - delete unlinking, cascades and delete-impact counts;
  - each timeline query;
  - search, sort, filter and paging for each table;
  - every dashboard figure, against hand-worked data;
  - validation and the error shapes, 401 and 503 included;
  - the host check, in local mode and the built app; FastAPI's description of the API, kept in local mode and turned off in the built app;
  - a record deleted while its page is read, shown as it was read rather than failing;
  - an activity's When sent with another zone's offset, stored as the team's time; `GET /api/config` giving the team's offset from UTC;
  - that every route but health and config refuses without a token, found by walking the app's own routes, so a new route can't be left open;
  - the token check: a good token, and ones that are expired, for another audience or issuer, signed with another key, malformed or missing; a token from a clock a little ahead accepted; a key fetched again when a token names a new one, but tokens naming made-up keys fetching the keys no more than once in the 30 seconds' wait; a key Supabase revokes refused once the keys are fetched again; keys out of reach a 503, not a sign-out; the stand-in's tokens refused outside local mode;
  - the mode: the built app won't start without its three settings, and names the missing one;
  - people: written on `GET /api/me` and on a change, a name or email updated, a missing display name falling back to the email;
  - who added and changed every kind of record, through each route and each rule, automatic entries and the contact made a customer included, and nothing in a request able to set them;
  - the top bar's search: each kind, part of a name in any case, accented letters, names that start with the text first, at most 5 of each;
  - the migrations: a new database gets the tables and the sample data, in the same transaction, so a start cut short leaves none and the next start fills them; a start that waited for another's leaves its data alone; an empty one stays empty, a database made before migrations keeps its data and is brought up to date, the migrations give the tables `db.py` describes, and they render as Postgres SQL, with row level security on every table;
  - that the API's types are up to date (`test_openapi.py`). Coverage is paused while FastAPI builds the description, which runs only FastAPI's own code: its tracer made the build five times slower, too near the one-second limit;
  - that the sample data keeps its promises (SD2 to SD5, SD8), that a reset works with another connection open, and that the database survives a restart.
- **Frontend unit tests (Vitest),** run in `America/Los_Angeles` to catch dates off by a day. They sit beside the code and draw each piece the way a user sees it, with the backend replaced by `src/test/fakeApi.ts`:
  - formatting of money, dates and follow-ups; expected revenue and its rounding; the pager's figures; the delete dialog's wording;
  - the API client's errors, each query and change, and the instant updates and their undoing when a save fails;
  - the shared components, the four forms (checks, what's sent, keeping what's typed, the activity form starting at the team's now) and the pickers;
  - the theme: Light, Dark and System in the menu, the tick, switching, what's stored, System following the device and its changes, and that switching still works when the browser won't store the choice;
  - signing in:
    - the sign-in screen's messages, and the stand-in sign-in;
    - the built app's sign-in, through Supabase's own client over a faked network;
    - the token on every request, and a 401 showing the sign-in screen;
    - the token kept from the last visit renewed as Accountable opens, so a changed name shows, with the wait for it cut short when Supabase doesn't answer;
    - a token Supabase can't renew for want of a connection failing the request with a message rather than signing out, and, as Accountable opens, a notice in place of the sign-in screen until Supabase answers;
    - a session Supabase's client ends itself, as when Supabase refuses to renew the token, showing SI5's message, even to a listener that comes later, while signing out, in this tab or another, shows none;
    - signing out clearing the cached data, and working when Supabase doesn't answer or local storage is full;
    - a 401 or a failed save from before the person signed out leaving the next person's session alone;
    - the menu keeping Sign out when `GET /api/me` fails;
  - the top bar: the search's groups, details, order and keys, and the menu's initials, name, email and Sign out;
  - who added a record or an entry, and "Sample data";
  - the color tokens (`styles/tokens.test.ts`): no raw color outside `tokens.css`, every `var(--…)` defined there, dark mode setting only tokens light mode has, the select's arrow matching `--ink-muted`, and the text and background pairs of QA3 at 4.5:1 or more in both modes;
  - every table, record page and dashboard panel, including empty states and errors;
  - the board: cards and figures, keyboard drops, the move sent, the message after it, the rollback, and drawing only the cards in view.
- **The scripts' tests (`node --test`),** in `scripts/parts.test.mjs`, test how a run of `npm test` or a check marks itself and how the Stop hook tells that one is in progress. Each test uses a folder of its own under `node_modules/.cache/`, except the hook's, which adds a run to the real folder of runs so that the hook never starts a check:
  - a run whose process is alive is listed; one whose process has ended, whose file hasn't been rewritten for 2 minutes, or whose file isn't named after a process id is ignored and its file removed; on Mac and Linux, a run in a process the user may not signal still counts;
  - a run rewrites its file, even after it was taken as stale, and removes it when it stops;
  - a run writes its file before it installs; when the install fails it runs no part and exits with 1; and on Mac and Linux, Ctrl+C ends it and takes its file;
  - the hook lets Claude stop without a check while a run is in progress, and at once when it was already sent back.

  `scripts/installed.test.mjs` tests when `npm run dev` installs: with nothing installed, over packages it has no record of installing, as after an upgrade, and after `package-lock.json` changes, but not again while the lock file is the one it installed, even when git has changed its line endings.

  `scripts/reviewer-read-only.test.mjs` runs the reviewer's shell hook as Claude Code does, with a command line on its input. It lets `sed -n` print lines, and blocks `sed` that writes, edits in place, runs a command, reads another file or reads `.env`. It still lets git's reading commands run and blocks the rest, and a refusal tells the reviewer it may print lines with `sed -n`.
- **End-to-end tests (Playwright).** Every test fails on a console error or warning, or on a request that leaves the computer. The tests reset their data with the seed command. They run in local mode, and each page starts signed in as a stand-in person, stored before it loads, as the theme is, except where a test signs in itself. A second backend on port 8002, on the same database file, proves that a new process sees every saved change. The first nine files are numbered after the MVP's nine success criteria, which is why their comments say "Criterion 1" and so on. Later files carry on the numbering:
  1. `01-start`: the app opens on the dashboard with sample data on every screen.
  2. `02-tables`: add, search, sort, page, edit and delete on each table. Every change survives a refresh and a restart. A new deal needs a name, an organization and a value. The delete dialog's wording is right and linked records stay unlinked. Seeding again brings back the sample data.
  3. `03-filters-and-links`: the status filter works, and record pages show their links.
  4. `04-pipeline`: dragging between and within columns persists after a refresh, including drops started the moment the one before is let go. Probability and totals change at once, and the old place fades. A deal added in a column takes its stage. Late chips show. Won and Lost hold only the last 30 days.
  5. `05-timelines`: activities and follow-ups appear in the right timelines, newest first. Stage entries appear. Follow-ups show on the dashboard and can be ticked done.
  6. `06-dashboard`: dashboard figures match the API. A win counts this month, gets today's date and makes its main contact a customer.
  7. `07-screens`: a screenshot of every screen at 1520px and 1280px, in both modes, saved to `test-results/screens/`, along with the sign-in screen, the search's results and the open menu. The sign-in panel has no shadow, as no panel has. Light mode is compared by eye with the chosen mockup, and dark mode with the colors under [Dark mode](visual-design.md#dark-mode). No text spills out of its box at 1024px.
  8. `08-speed`: with `--large` data, each screen shows within a second, timed inside the page from the click to the first frame with its data. A drag, an edit and an add show before the server replies.
  9. `09-console`: no console errors or warnings on any screen, form, dialog or menu, the sign-in screen included, and axe finds no serious or critical problems, in both modes.
  10. `10-dark-mode`: a new browser follows the device, light or dark, and so does one holding an unknown stored value. The menu's Dark switches every section to dark mode, and Light back. System follows the device as it changes. The choice survives a reload and signing out, and a page reloaded in dark mode is dark before the app loads.
  11. `11-sign-in`: signed out, every address shows the sign-in screen and every API route but health and config answers 401. Signing in opens the address asked for. A missing email or password says so. Sign out shows the sign-in screen, in other tabs too, a reload stays signed out, and the next person to sign in sees none of the last one's data.
  12. `12-search`: the top bar finds an organization, a contact and a deal by part of a name in another case, and opens each with the mouse and with the keys.
  13. `13-people`: a record added by one stand-in person and changed by another shows both names, an entry shows who added it, the dot between a name and its date or time has at least 4px either side, a person without a display name shows their email, and the sample data shows "Sample data". The menu shows the right initials.

- **Coverage:** the unit tests must cover at least 80% of the code. Vitest measures lines, statements, functions and branches in `frontend/src`, leaving out the tests and their helpers in `src/test/`, `main.tsx` (it only mounts the app) and the generated `schema.d.ts`. pytest measures statements and branches in `backend/accountable`. The scripts' tests have no coverage measure.

Passing tests isn't enough on its own: before a change is called done, someone uses it in Chrome the way a salesperson would, with the console open, and checks each screen by eye, in both modes. A change that touches sign-in, the database or the deploy is also tried in the built app with `npm start`, signed in against Supabase (RN7), since no automated test reaches Supabase or Postgres.
