# Spec: Running and sample data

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

### Running and keeping data

- **RN1.** With Node 24 or later and uv installed, `npm run dev` installs whatever is missing, starts the backend and the frontend, and opens the dashboard in the browser. If Accountable is already running, it just opens the browser. If port 8000 or 5173 is taken by another program, it says which. Ctrl+C stops both servers.
- **RN2.** The data lives in `data/accountable.db`. Git ignores the whole `data/` folder, so a backup copied there isn't committed either. A new database file is created and filled with the sample data on the first start. An existing database that's empty stays empty.
- **RN3.** Every change is saved before the screen confirms it, and is still there after a refresh or a restart.
- **RN4.** `npm run seed` resets the data to the sample data after asking (concern 4). Without a terminal to ask in, it stops and points to `--yes`. It works while the app is running, and a refresh shows the reset data.
- **RN5.** The same commands work on Windows, Mac and Linux.
- **RN6.** After the first install, nothing needs the internet. The fonts are bundled and there are no CDN links.

## Design

### Commands and first run

| Command | What it does |
|---|---|
| `npm run dev` | `scripts/dev.mjs`: runs `npm install` if nothing is installed yet (no `node_modules/.package-lock.json`) and `uv sync`, then starts uvicorn and Vite together. It opens the browser at the dashboard once both answer, and stops both on Ctrl+C. It uses only what comes with Node, since it runs before `npm install`. |
| `npm test` | `scripts/test.mjs` installs whatever is missing (`scripts/dev.mjs --install-only`), then runs the frontend's type check, Vitest, pytest, the scripts' tests (`node --test`) and Playwright. Each part runs even if an earlier one fails, a summary says which passed, and it fails if any test fails, a test is left as `.only`, or the unit tests cover less than 80% of the code. |
| `npm run check` | `scripts/check.mjs` installs whatever is missing, then runs Prettier, ESLint, ruff format, ruff check, ty, gitleaks and every part of `npm test`. Each runs even if an earlier one fails, a summary says which passed, and it fails if any of them fails. See [Checks](checks.md#checks). |
| `npm run check:quick` | The same, without the end-to-end tests. |
| `npm run format` | Fixes the formatting: Prettier on the frontend, the end-to-end tests and the scripts, and ruff format on the backend. |
| `npm run seed` | Resets the database to the sample data after asking. Takes `-- --yes` and `-- --large`. |
| `npm run types` | Writes the API's description to `frontend/openapi.json` and regenerates `frontend/src/api/schema.d.ts` from it. Run it after any change to the API: `test_openapi.py` fails until you do. |

`docs/STATUS.md` explains how to install Node and uv, how to run the app, and that copying `data/accountable.db` is the backup.
