# Spec: Architecture

One area of Accountable's spec. [`docs/spec.md`](../spec.md) has the summary, the terms and the [index of areas](../spec.md#areas).

## Design

### Architecture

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
- One place reads the clock on each side: `clock.py` (`now()` and `today()`) on the backend, and `today()` in `format.ts` on the frontend. Both read the same computer's clock. Tests fix the clock through them.
- Every query is a SQLAlchemy Core expression that also runs on Postgres: months are grouped by date ranges, not SQLite's date functions, and search uses `ilike()`. Only `db.py` holds settings that apply only to SQLite.
- The frontend's API types are generated from FastAPI's own description of the API, so they can't drift from the backend (see [Commands](running.md#commands-and-first-run)).

#### Repo layout

```
package.json            npm workspaces (frontend); scripts: dev, prepare, test, check, check:quick, format, seed, types
scripts/dev.mjs         npm run dev: installs what's missing, starts both servers, opens the browser
scripts/parts.mjs       the parts of npm test and npm run check, run in turn and summed up, and which runs are in progress
scripts/parts.test.mjs  node --test: which runs are in progress, and the Stop hook's skip
scripts/test.mjs        npm test: the five parts of the tests
scripts/check.mjs       npm run check: formatting, lint rules, types, secrets and the tests
scripts/gitleaks.mjs    downloads the pinned gitleaks once, then scans the history and the files, or the staged changes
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
  app.py                  create_app(), the routers under /api, errors, the host check, seeding a new database
  config.py               the database path (ACCOUNTABLE_DB, or data/accountable.db)
  clock.py                now() and today(), the only place the backend reads the clock
  db.py                   the four tables, their indexes and constraints, and the engine
  stages.py               stages, usual probabilities, statuses, types and kinds
  schemas.py              Pydantic models for every request and reply
  rules.py                stage changes, positions, expected revenue, late deals, furthest stage
  listing.py              search, sort and paging for the three tables
  timeline.py             the three timeline queries
  pipeline.py             the board, its cards and figures
  dashboard.py            every dashboard figure
  seed.py, sample_names.py  the sample data and npm run seed
  openapi.py              writes frontend/openapi.json
  routers/                thin HTTP layers: health, organizations, contacts, deals, activities, pipeline, dashboard
backend/tests/          pytest
frontend/               React + Vite + TypeScript, Vitest tests beside the code
  openapi.json            the API's description, generated and committed
  index.html              sets the remembered mode before the app loads (SH7)
  src/api/                the fetch client, generated types (schema.d.ts), query and mutation hooks
  src/lib/                formatting, stages, deal figures, delete wording, pager, Zod schemas, address state, the mode
  src/components/         the shell and shared pieces: tables, pager, dialogs, pickers, timeline, chips
  src/forms/              the four forms
  src/screens/            Dashboard/, Organizations, Contacts, Deals, Pipeline/, the record pages, PageNotFound
  src/styles/             tokens.css (every color, for both modes) and global.css
e2e/                    Playwright tests
data/                   the database (git-ignored)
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
| Dialogs, popovers, tooltips | Radix UI primitives (`radix-ui`) |
| Searchable pickers | cmdk, inside a Radix popover |
| Messages | Sonner |
| Dates | date-fns |
| Icons | lucide-react |
| Fonts | Fontsource: Instrument Sans, Instrument Serif and JetBrains Mono |
| API types | openapi-typescript |
| Backend | FastAPI, Pydantic, SQLAlchemy Core, uvicorn |
| Tests | Vitest with Testing Library, pytest with FastAPI's TestClient, Playwright Test with axe (`@axe-core/playwright`) |

Styling is plain CSS Modules, with the design tokens as CSS custom properties in `tokens.css`. Every color is a token there, with its value for each mode. Components read the tokens, never raw hex values, and that includes the charts, the stage colors in `lib/stages.ts`, the mark and the select's arrow. No component picks a color by mode.

### Frontend

- **Data:** each screen reads through TanStack Query hooks in `frontend/src/api/`. A change follows one pattern, in `api/mutations.ts`: cancel fetches in flight, keep a copy, update the cached data at once, put the copy back on failure, and refetch once the last waiting change has settled. It then invalidates whatever it affects. For example, a move invalidates the pipeline, the deal, the deals table, the dashboard and the affected timelines. So going back to a screen shows its data straight away and refreshes it quietly. The rail starts fetching a section's data as it's pointed at.
- **Errors:** `api/client.ts` turns an error reply into `ApiError`, with the messages for each field, and a connection failure into `BackendDownError`, which shows the "Accountable has stopped" message (SH5).
- **Formatting:** one module, `lib/format.ts`, formats money, dates, times, follow-ups and percentages, so they look the same everywhere.
- **No StrictMode:** people run Accountable with `npm run dev`, React's development build, where StrictMode draws every component twice. That made screens too slow with the large data set.
