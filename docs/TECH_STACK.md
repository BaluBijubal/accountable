This project will use the following high level technical stack:

1. Node.js 26, the current LTS (24 or later works) / TypeScript for the frontend, using React and Vite, in `frontend/`
2. Python 3.12 for the backend using uv, with FastAPI, in `backend/`, with `pyproject.toml` and `uv.lock` at the repo root

The frontend gets its data from the backend's JSON API. The backend uses SQLAlchemy Core with no raw SQL, and fills the database with the sample data when it's new.

Accountable runs in one of two ways:

- **Local mode** (`ACCOUNTABLE_MODE=local`), which `npm run dev`, `npm run seed` and the tests use. The data lives in a SQLite file, `data/accountable.db`, which git ignores; copying it is the backup. Signing in is a stand-in that checks no password and never reaches the internet.
- **The built app**, which Render runs and `npm start` tries on this computer. Supabase provides the sign-in and the database, Postgres, reached with psycopg 3. The frontend signs in with Supabase's JavaScript client (`@supabase/supabase-js`), for Auth only, and the backend checks each request's token with PyJWT against Supabase's published keys. Its three settings, `DATABASE_URL`, `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY`, live in `.env`, which git ignores, and on Render in the service's settings.

Alembic brings the tables up to date on every start, on SQLite and Postgres alike, with one file per migration in `backend/accountable/migrations/versions/`.

Prefer popular, well-supported libraries to custom code, such as for the data tables (TanStack Table), the charts (Recharts) and the drag-and-drop pipeline (dnd-kit). Don't hand-roll what a mature library does well. The full list is under Libraries in `docs/specs/architecture.md`.

The fonts come from the Fontsource npm packages, not from Google Fonts, so the app needs no internet connection. They hold the same fonts the brand names: Instrument Sans, Instrument Serif and JetBrains Mono.

It's deployed to Render's free plan as one web service, described in `render.yaml`: FastAPI serves the built frontend and the API. On this computer the backend listens on 127.0.0.1 only.

To run it you need Node.js and uv installed. Everything else installs the first time `npm run dev` runs, which is the only time local mode needs the internet.

Commands are npm scripts in a `package.json` at the repo root, with `frontend/` as an npm workspace, so they work the same on Mac, Linux and Windows:

- `npm run dev` installs anything missing, starts the backend in local mode and the frontend together, and opens the dashboard in the browser
- `npm start` builds the frontend and runs the built app at http://127.0.0.1:8080 against Supabase, with the settings from `.env`, the way Render runs it. `npm run build` only builds the frontend.
- `npm test` runs all the tests and fails if any test fails, or if the unit tests cover less than 80% of the code
- `npm run check` runs every check and fails if any of them fails: Prettier and ESLint for the frontend, ruff format, ruff check and ty for the backend, gitleaks for secrets, and `npm test`. `npm run check:quick` leaves out the end-to-end tests, and `npm run format` fixes the formatting.
- `npm run types` regenerates the frontend's types from the API's description, after any change to the API.
- `npm run seed` resets the local database to the sample data. It first says what will be lost and asks you to type `yes`. `npm run seed -- --yes` skips the question, and `npm run seed -- --large` loads a few thousand of each record for speed checks.

`docs/STATUS.md` says how to run the app. `README.md` is the course's own guide, so leave it as it is.

Testing will cover:

1. Unit tests for the frontend, using Vitest, with coverage measured by `@vitest/coverage-v8`
2. Unit tests for the backend, using pytest, with coverage measured by `pytest-cov`
3. Tests of the scripts and hooks behind the checks, in `scripts/*.test.mjs`, using Node's own test runner (`node --test`), which needs no package
4. End-to-end tests of the whole app in a browser, in `e2e/`, using Playwright Test (`@playwright/test`) with the installed Google Chrome. They start the app themselves, so `npm test` needs nothing else running.

Every unit test must run in under a second: pytest fails a slower one, and Vitest's `testTimeout` is 1,000ms. On CI's slower machine (with `CI` set) pytest doesn't time them and Vitest allows 5 seconds.

The tests run in local mode, with a database of their own set through `ACCOUNTABLE_DB`, so running them never changes your data and never reaches Supabase. The end-to-end tests start their own servers on ports 8001 and 5174, so they can run while `npm run dev` is running.

The checks behind `npm run check`:

- Formatting: Prettier for the frontend, the end-to-end tests and the scripts, and ruff format for the backend.
- Lint rules: ESLint 9 with `@eslint/js`, `typescript-eslint`, `eslint-plugin-react-hooks` and `eslint-plugin-jsx-a11y`, each with its recommended rules, and ruff check with its default rules. Both limit each function's cyclomatic complexity to 15.
- Types: tsc for the frontend and ty for the backend.
- Secrets: gitleaks, a single program rather than a package. `scripts/gitleaks.mjs` downloads a pinned release from GitHub the first time, checks its SHA-256 and keeps it in `node_modules/.cache/`, so it needs the internet once, like the first install.

Hooks run some of the checks without being asked:

- Git hooks: lefthook, an npm package that `npm install` sets up through the `prepare` script. Before each commit it formats the staged files, then runs the lint rules, the type checks and gitleaks (`lefthook.yml`).
- Claude Code hooks, in `.claude/settings.json` with their scripts in `.claude/hooks/`: one runs `npm run check:quick` when Claude finishes a turn, and one blocks any edit to `.env`.

Claude Code has two subagents in `.claude/agents/`, both on Sonnet: reviewer, which reviews a change against `docs/REVIEW.md` and only reads, and ui-check, which checks the running app in the browser through the Playwright MCP server (`.mcp.json`). Each has a hook of its own in `.claude/hooks/`: one keeps the reviewer's shell commands to ones that read, and one keeps ui-check's screenshots in the git-ignored `.playwright-mcp/`.

CI is GitHub Actions (`.github/workflows/ci.yml`). On every push to any branch it runs gitleaks, then `npm run check:quick`, on GitHub's Ubuntu runner. It leaves out the end-to-end tests, which run only on your own computer.

Windows and Chrome are the tested platform and browser. On Linux (Ubuntu), every check but the end-to-end tests has passed, and CI runs those checks there. Nothing in the code is platform-specific, but Mac, Safari and Firefox are untested until someone tries them.
