# Spec: Architecture

One area of Accountable's spec. [`docs/spec.md`](../spec.md) has the summary, the terms and the [index of areas](../spec.md#areas).

## Design

### Architecture

Accountable runs two ways, with the same code.

Local mode, under `npm run dev` and the tests:

```
Browser ── React app (Vite, localhost:5173), with the stand-in sign-in
              │  /api/* is proxied, with the stand-in's token
              ▼
           FastAPI (uvicorn, 127.0.0.1:8000, ACCOUNTABLE_MODE=local)
              │  SQLAlchemy Core
              ▼
           SQLite: data/accountable.db
```

The built app, on Render and under `npm start`:

```
Browser ── React app (built) ─────────────── Supabase Auth: email and password
              │  /api/* with Supabase's token
              ▼
           FastAPI (uvicorn: Render's port, or 127.0.0.1:8080), serving the built frontend too
              │  SQLAlchemy Core
              ▼
           Postgres on Supabase
```

- The backend owns every rule: stage changes, deletes, timelines, the dashboard's figures and who added what. Each request runs in one transaction, so a change is either saved whole or not at all.
- The frontend shows the data and sends changes. To update the screen at once (PF2), it repeats a few calculations, such as column totals and expected revenue. The server's answer then replaces them.
- Paging, search and sort all happen in SQL, so screens stay fast however many records there are.
- One switch picks the mode: `ACCOUNTABLE_MODE=local` gives SQLite and the stand-in sign-in, and without it the backend is the built app, with Postgres and Supabase's sign-in (see [Sign-in and people](people.md#backend)). The frontend follows how it's served: Vite's dev server has the stand-in, and the build has Supabase's sign-in.
- One place reads the clock on each side: `clock.py` (`now()` and `today()`) on the backend, and `today()` in `format.ts` on the frontend. In local mode both read this computer's clock. In the built app the backend reads the server's, in the time zone `TZ` sets, and the frontend reads the browser's (concern 23), except where the activity form starts its When: there it adds the team's offset from UTC, which `GET /api/config` gives, to the time now (`api/teamClock.ts`, `nowInput()` in `format.ts`). Tests fix the clock through them.
- Every query is a SQLAlchemy Core expression that runs on SQLite and Postgres alike: months are grouped by date ranges, not SQLite's date functions, and search uses `ilike()`. Only `db.py` holds settings that apply to one of them (see [Data model](data.md#data-model)).
- The frontend's API types are generated from FastAPI's own description of the API, so they can't drift from the backend (see [Commands](running.md#commands-and-first-run)).

#### Repo layout

```
package.json            npm workspaces (frontend); scripts: dev, start, build, prepare, test, check, check:quick, format, seed, types
scripts/dev.mjs         npm run dev: installs what's missing, starts both servers in local mode, opens the browser
scripts/installed.mjs   whether package-lock.json has changed since dev.mjs last ran npm install
scripts/installed.test.mjs  node --test: when dev.mjs installs again
scripts/start.mjs       npm start: installs what's missing, builds the frontend, starts the built app with the settings in .env
scripts/parts.mjs       the parts of npm test and npm run check, run in turn and summed up, and which runs are in progress
scripts/parts.test.mjs  node --test: which runs are in progress, and the Stop hook's skip
scripts/reviewer-read-only.test.mjs  node --test: what the reviewer's shell hook lets run
scripts/test.mjs        npm test: the five parts of the tests
scripts/check.mjs       npm run check: formatting, lint rules, types, secrets and the tests
scripts/gitleaks.mjs    downloads the pinned gitleaks once, then scans the history and the files, or the staged changes
render.yaml             the Render web service: build, start, health check and the names of its settings
.env.example            the built app's three settings, with no values
pyproject.toml, uv.lock, .python-version (3.12); also ruff, ty and coverage settings
playwright.config.ts    the end-to-end tests' servers, browser, traces and screenshots
eslint.config.mjs, .prettierrc.json, .prettierignore, .gitleaks.toml   the checks' settings
lefthook.yml            the git pre-commit hook: formats the staged files, then lint rules, types and secrets
.github/workflows/ci.yml  CI on GitHub: gitleaks, then npm run check:quick, on every push
.claude/settings.json   Claude Code's settings, with its two hooks:
  hooks/check-on-stop.mjs  runs npm run check:quick when Claude finishes a turn
  hooks/protect-env.mjs    blocks any edit to .env
.claude/agents/         Claude Code's two subagents, each with a hook of its own:
  reviewer.md              reviews a change against docs/REVIEW.md (hooks/reviewer-read-only.mjs)
  ui-check.md              checks the running app in the browser (hooks/ui-check-files.mjs)
.claude/skills/brand/   the brand skill: fonts, colors, surfaces and tone
backend/accountable/    the FastAPI app:
  app.py                  create_app(), the routers under /api, errors, the host check, the migrations and the sample data on start, serving the built frontend
  config.py               the mode (ACCOUNTABLE_MODE), the local database's path (ACCOUNTABLE_DB, or data/accountable.db) and the built app's settings
  auth.py                 the token check, the stand-in sign-in and the people
  clock.py                now(), today(), the team's UTC offset and team_time(): the only place the backend reads the clock
  db.py                   the tables, their indexes and constraints, the engine, and the settings for SQLite or Postgres
  migrations/             Alembic: env.py and one file per migration in versions/
  stages.py               stages, usual probabilities, statuses, types and kinds
  schemas.py              Pydantic models for every request and reply
  rules.py                stage changes, positions, expected revenue, late deals, furthest stage, who added and changed
  listing.py              search, sort and paging for the three tables
  search.py               the top bar's search
  timeline.py             the three timeline queries
  pipeline.py             the board, its cards and figures
  dashboard.py            every dashboard figure
  seed.py, sample_names.py  the sample data and npm run seed
  openapi.py              writes frontend/openapi.json
  routers/                thin HTTP layers: health, session (config and me), search, organizations, contacts, deals, activities, pipeline, dashboard
backend/tests/          pytest
frontend/               React + Vite + TypeScript, Vitest tests beside the code
  openapi.json            the API's description, generated and committed
  index.html              sets the remembered theme before the app loads (SH7)
  dist/                   the build, served by FastAPI in the built app (git-ignored)
  src/api/                the fetch client, generated types (schema.d.ts), query and mutation hooks
  src/auth/               the session (Supabase's sign-in, or the stand-in) and the sign-in screen
  src/test/               what the tests share: the faked API and Supabase Auth, a fake session, sample records, render helpers and the setup
  src/lib/                formatting, stages, deal figures, delete wording, pager, Zod schemas, address state, the theme, initials
  src/components/         the shell, the top bar with its search and menu, and shared pieces: tables, pager, dialogs, pickers, timeline, chips
  src/forms/              the four forms
  src/screens/            Dashboard/, Organizations, Contacts, Deals, Pipeline/, the record pages, PageNotFound
  src/styles/             tokens.css (every color, for both modes) and global.css
e2e/                    Playwright tests
data/                   the local database (git-ignored)
docs/                   this spec (spec.md, and one file per area in specs/), the stack, status, review policy, mockups, and one folder per change in changes/
```

### Libraries

| Need | Library |
|---|---|
| Routing | React Router |
| Server data, caching, instant updates | TanStack Query |
| Tables (sorting and paging done on the server) | TanStack Table |
| Drawing only the cards in view on the board | TanStack Virtual (`@tanstack/react-virtual`) |
| Charts | Recharts |
| Drag and drop | dnd-kit (`@dnd-kit/core`, `@dnd-kit/sortable`) |
| Forms and checks | React Hook Form with Zod |
| Dialogs, popovers, tooltips, the menu | Radix UI primitives (`radix-ui`) |
| Searchable pickers and the top bar's search | cmdk, inside a Radix popover |
| Messages | Sonner |
| Dates | date-fns |
| Icons | lucide-react |
| Fonts | Fontsource: Instrument Sans, Instrument Serif and JetBrains Mono |
| API types | openapi-typescript |
| Signing in, in the built app | Supabase's JavaScript client (`@supabase/supabase-js`), for Auth only |
| Backend | FastAPI, Pydantic, SQLAlchemy Core, uvicorn |
| Postgres | psycopg 3 |
| Migrations | Alembic |
| Checking Supabase's tokens | PyJWT, with its `crypto` extra for Supabase's signing keys |
| Tests | Vitest with Testing Library, pytest with FastAPI's TestClient, Playwright Test with axe (`@axe-core/playwright`) |

Styling is plain CSS Modules, with the design tokens as CSS custom properties in `tokens.css`. Every color is a token there, with its value for each mode. Components read the tokens, never raw hex values, and that includes the charts, the stage colors in `lib/stages.ts`, the mark and the select's arrow. No component picks a color by mode.

### Frontend

- **Data:** each screen reads through TanStack Query hooks in `frontend/src/api/`. A change follows one pattern, in `api/mutations.ts`: cancel fetches in flight, keep a copy, update the cached data at once, put the copy back on failure, and refetch once the last waiting change has settled. A change that answers after its person has signed out puts nothing back, says nothing and refetches nothing (SI4). It then invalidates whatever it affects. For example, a move invalidates the pipeline, the deal, the deals table, the dashboard and the affected timelines. So going back to a screen shows its data straight away and refreshes it quietly. The rail starts fetching a section's data as it's pointed at. Screens also fetch again when the browser tab comes back into view, which is when other people's changes show (concern 22).
- **Errors:** `api/client.ts` turns an error reply into `ApiError`, with the messages for each field, a 401 into `SignedOutError`, which ends the sign-in the request went out under and shows the sign-in screen (SI5), and a connection failure into `BackendDownError`, which shows the "Accountable has stopped" message (SH5).
- **Formatting:** one module, `lib/format.ts`, formats money, dates, times, follow-ups and percentages, so they look the same everywhere.
- **No StrictMode:** Accountable is built and tried with `npm run dev`, React's development build, where StrictMode draws every component twice. That made screens too slow with the large data set.
