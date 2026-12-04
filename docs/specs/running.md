# Spec: Running, deploying and sample data

One area of Accountable's spec. [`docs/spec.md`](../spec.md) has the summary, the terms and the [index of areas](../spec.md#areas).

## Requirements

### Sample data

- **SD1.** The sample data is for a fictional B2B software company that sells annual subscriptions and setup projects. Every name is made up. It makes every screen look alive the first time Accountable starts.
- **SD2.** About 30 organizations across at least eight industries, such as healthcare, logistics, retail, manufacturing, financial services, education, hospitality and construction. A few have no website or notes.
- **SD3.** About 90 contacts at every status. A few have no organization. Every main contact of a won deal is a customer.
- **SD4.** About 90 deals of $5,000 to $150,000:
  - About 35 open deals across the four open stages. Several are late, and several are due to close in the next three months.
  - About 35 won over the last 12 months, with at least one win every month and a gentle rise.
  - About 20 lost.
  - Among the won and lost, at least 4 won and 3 lost in the last 30 days.
- **SD5.** About 300 activities over the year: notes, calls and emails, stage-change entries that match each deal's history, and became-a-customer entries. About 6 follow-ups are overdue and about 8 upcoming. Some are due later, and some are done.
- **SD6.** Dates are set relative to the day the data is seeded. Seeding twice on the same day gives the same data.
- **SD7.** `npm run seed -- --large` makes a large data set for speed checks: about 3,000 organizations, contacts and deals and several thousand activities, following the same rules.
- **SD8.** The sample data has no person behind it. Who added and who last changed each record show "Sample data" until someone changes it (PE3).

### Running and keeping data

- **RN1.** With Node 24 or later and uv installed, `npm run dev` installs whatever is missing, starts the backend and the frontend in local mode, and opens the dashboard in the browser. If Accountable is already running, it just opens the browser. If port 8000 or 5173 is taken by another program, it says which. Ctrl+C stops both servers. Local mode keeps its data in SQLite (RN2) and signs in with the stand-in (SI6). It never reads `.env`, never reaches Supabase, and answers only this computer.
- **RN2.** Local mode's data lives in `data/accountable.db`. Git ignores the whole `data/` folder, so a backup copied there isn't committed either. A new database file gets its tables and the sample data on the first start (RN10). An existing database that's empty stays empty.
- **RN3.** Every change is saved before the screen confirms it, and is still there after a refresh or a restart, in local mode and in the built app.
- **RN4.** `npm run seed` resets the local data to the sample data after asking (concern 4). Without a terminal to ask in, it stops and points to `--yes`. It works while the app is running, and a refresh shows the reset data. It works only on the local file, and never touches Supabase.
- **RN5.** The same commands work on Windows, Mac and Linux.
- **RN6.** After the first install, `npm run dev`, `npm run seed` and the tests need no internet. The fonts are bundled and there are no CDN links. The built app needs the internet, for Supabase (concern 20).

### The built app and Render

- **RN7.** `npm start` runs the built app on this computer the way Render runs it, to try it before a deploy. It installs whatever is missing, builds the frontend, and starts one server at `http://127.0.0.1:8080` that serves the frontend and the API. It signs in with Supabase and keeps the data in Postgres on Supabase, using the settings in `.env`. Like Render, it runs the migrations as it starts (RN10). If another program has port 8080, it says so and stops. Ctrl+C stops it.
- **RN8.** The built app's settings are `DATABASE_URL` (Supabase's Postgres connection string), `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY`. On this computer they live in `.env`, which git ignores, and `.env.example` lists them with no values. On Render they're entered in the service's settings, never in `render.yaml`. If one is missing, the built app won't start, and says which.
- **RN9.** Accountable runs on Render's free plan as one web service, described in `render.yaml`. FastAPI serves the built frontend and the API, and it answers at the service's onrender.com address. Render deploys `main` each time it changes, once CI has passed on it.
- **RN10.** Every start of the backend, in local mode or the built app, brings the database's tables up to date with the migrations before it answers. A database with no tables gets them, then the sample data: a new local file, or Supabase on the first deploy. The sample data goes in with the tables, in one transaction, so a start cut short leaves no tables and the next start begins again. Starts that overlap, such as a deploy starting the new server while the old one still runs, take turns under the write lock, and a start that finds the tables already made leaves them and their data alone. A local database made before migrations keeps its data and is brought up to date.
- **RN11.** People are added in Supabase's dashboard: a user with their email and a password, already confirmed, and `display_name` in their user metadata. Sign-ups stay turned off in Supabase's Auth settings, so nobody can add themselves (concern 25). `docs/STATUS.md` has the steps.

## Design

### Commands and first run

| Command | What it does |
|---|---|
| `npm run dev` | `scripts/dev.mjs`: runs `npm install` unless `package-lock.json` is the one it last installed from, so a first run, an install made before this check and a pull that adds a package all install (`scripts/installed.mjs` keeps the lock file's SHA-256, line endings aside, in `node_modules/.accountable-installed`), and `uv sync`, then starts uvicorn in local mode (`ACCOUNTABLE_MODE=local`) and Vite together. It opens the browser at the dashboard once both answer, and stops both on Ctrl+C. It uses only what comes with Node, since it runs before `npm install`. |
| `npm start` | `scripts/start.mjs`: installs whatever is missing, runs `npm run build`, reads `.env` with Node's own `process.loadEnvFile()`, then starts uvicorn on 127.0.0.1:8080 with those settings (RN7). It uses only what comes with Node. |
| `npm run build` | Builds the frontend into `frontend/dist/`, which git ignores. Render's build runs it too. |
| `npm test` | `scripts/test.mjs` installs whatever is missing (`scripts/dev.mjs --install-only`), then runs the frontend's type check, Vitest, pytest, the scripts' tests (`node --test`) and Playwright. Each part runs even if an earlier one fails, a summary says which passed, and it fails if any test fails, a test is left as `.only`, a unit test takes a second or more (see [Testing](checks.md#testing)), or the unit tests cover less than 80% of the code. |
| `npm run check` | `scripts/check.mjs` installs whatever is missing, then runs Prettier, ESLint, ruff format, ruff check, ty, gitleaks and every part of `npm test`. Each runs even if an earlier one fails, a summary says which passed, and it fails if any of them fails. See [Checks](checks.md#checks). |
| `npm run check:quick` | The same, without the end-to-end tests. |
| `npm run format` | Fixes the formatting: Prettier on the frontend, the end-to-end tests and the scripts, and ruff format on the backend. |
| `npm run seed` | Resets the local database to the sample data after asking. Takes `-- --yes` and `-- --large`. It never reads `.env`. |
| `npm run types` | Writes the API's description to `frontend/openapi.json` and regenerates `frontend/src/api/schema.d.ts` from it. Run it after any change to the API: `test_openapi.py` fails until you do. |

Only `npm start` reads `.env`, so `npm run dev`, `npm run seed`, `npm test` and the checks behave the same with or without the settings in it.

`docs/STATUS.md` explains how to install Node and uv, how to run the app, that copying `data/accountable.db` is the backup of the local data, how to deploy to Render and how to add a person.

### Render

`render.yaml` describes one web service on the free plan, from this repo's `main` branch:

- Its build installs the packages as locked (`npm ci`, `uv sync --locked`) and runs `npm run build`.
- Its start command runs uvicorn on `0.0.0.0` at Render's `$PORT`. The backend runs the migrations, then serves `frontend/dist/` and the API.
- Its health check is `/api/health`.
- Render picks the Python from `.python-version`, which names 3.12, so it takes 3.12's latest patch. It sets no `PYTHON_VERSION`, which Render would put first and which must name a patch, such as 3.12.11. `NODE_VERSION` is `24`, and `UV_PYTHON_DOWNLOADS` is `never`, so uv uses Render's own Python, which is still there when the service starts.
- It names `DATABASE_URL`, `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` with `sync: false`, so Render asks for their values and the file holds none. It sets `TZ` to the team's time zone, `Europe/London`, which isn't a secret (concern 23).
- `DATABASE_URL` is Supabase's session pooler connection string, which works over IPv4. Supabase's direct connection needs IPv6.

### Serving the built frontend

In the built app, FastAPI serves `frontend/dist/`: its hashed files under `/assets/` with a long cache, and `index.html` with no cache for every other address outside `/api`, so React Router handles the address (SH2). An unknown address under `/api` is a 404 in JSON. FastAPI's own pages that describe the API, `/docs`, `/redoc` and `/openapi.json`, are turned off in the built app, so they show the sign-in screen like any other address. Local mode keeps them.
