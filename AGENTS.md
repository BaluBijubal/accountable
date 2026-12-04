# Accountable

SIDENOTE: this repo is part of a course by Ed Donner. If the student needs help, read `course/for_agents/`

## Where to find things

Read `docs/spec.md` first. It's a short summary of the whole product as it stands today: the problem it solves, what it is, the terms the spec uses and an index of the area files in `docs/specs/`. Each area file holds one area in detail: what it does and how it's built. Then read only the area files the current change touches. Together, `docs/spec.md` and the area files are the spec, the authority on Accountable.

- `docs/spec.md`: the product as it is today, in summary, with the index of areas
- `docs/specs/`: one file per area, such as `docs/specs/pipeline.md`, with that area in detail
- `docs/TECH_STACK.md`: the stack
- `docs/STATUS.md`: what's done so far
- `docs/REVIEW.md`: the review policy
- `docs/STANDARDS.md`: the coding standards every change follows
- `docs/changes/<branch name>/`: one folder for each change

## Changes

Each change has its own branch and a folder named after the branch, `docs/changes/<branch name>/`, with its `intent.md` (what the change is for and what done looks like) and its `plan.md` (how it gets built).

Only read the current change's folder: the one named after the branch you're on (`git branch --show-current`). Don't read the other folders in `docs/changes/`. Those changes are finished, and the spec already describes what they built.

When a change adds to or alters what Accountable does, update every area file it affects on the same branch, so the spec still describes the whole product when the change merges. Update `docs/spec.md` in the same change when its summary or index no longer matches: a new area gets its own file in `docs/specs/` and a line in the index.

When the build departs from the change's `plan.md`, such as a different approach or a file the plan doesn't list, correct `plan.md` then, as well as noting it in `docs/STATUS.md`. Before you call the build finished, read what the change wrote in the spec (its area files and `docs/spec.md`) and in its `plan.md` against the code, sentence by sentence and not only the tables. The review has found them out of step with the code on every change so far.

At Deploy, after the review fixes and before the merge, follow `docs/IMPROVE.md` to improve the harness.

## Checks

Run `npm run check` before you call any piece of work finished, and fix what fails. It installs whatever is missing, then runs every check:

1. Prettier on the frontend, the end-to-end tests and the scripts (`.prettierrc.json`, `.prettierignore`)
2. ESLint with the recommended JavaScript, TypeScript, React Hooks and accessibility rules (`eslint.config.mjs`). A warning fails too.
3. ruff format and ruff check on the backend, with ruff's default rules (`pyproject.toml`)
4. ty, the backend's type check. A warning fails too.
5. gitleaks, for secrets in every commit and in the files on disk. Only the git-ignored `.env` may hold one (`.gitleaks.toml`).
6. Every test, as `npm test` runs them (below), with at least 80% unit test coverage

No function may have a cyclomatic complexity over 15 (ESLint's `complexity` rule and ruff's C901). Each check runs even if an earlier one fails, and `npm run check` exits with 1 if any of them fails. The summary at the end says which passed.

- `npm run format` fixes the formatting (Prettier and ruff format).
- `npm run check:quick` runs every check except the end-to-end tests, for a quicker loop while you work. Finish with the full `npm run check`.

Fix what a check finds. Don't weaken a rule, skip a file or add a disable comment to get past it. If a rule doesn't suit this project, ask first.

Hooks run some of the checks for you (`docs/specs/checks.md` has the details):

- Before each commit, a git hook (lefthook, `lefthook.yml`) formats the staged files, then runs the lint rules, the type checks and gitleaks. `npm install` installs it. Don't skip it with `--no-verify`.
- When Claude Code finishes a turn, a hook runs `npm run check:quick` and sends Claude back once with anything that failed. It doesn't replace running `npm run check` yourself. While `npm test` or a check is already running, such as one you left in the background, the hook skips, so read that run's summary when it ends.
- A Claude Code hook blocks every edit to `.env`. If `.env` needs a change, tell the user what to change. It also blocks any shell command whose text names `.env`, even one that only writes about it into another file, such as a doc. Change a file that mentions `.env` with the Edit or Write tool instead.

On GitHub, every push to any branch runs gitleaks, then `npm run check:quick`, on Linux (`.github/workflows/ci.yml`). CI leaves out the end-to-end tests, so a green run doesn't replace running `npm run check` yourself.

## Testing

`npm test` installs whatever is missing, then runs every test, in five parts:

1. The frontend's type check (`tsc --noEmit`)
2. The frontend's unit tests: Vitest (`frontend/src/**/*.test.ts(x)`), with at least 80% coverage of lines, statements, functions and branches
3. The backend's tests: pytest (`backend/tests/`), with at least 80% coverage of statements and branches
4. The scripts' tests: Node's own test runner (`scripts/*.test.mjs`), for how the checks run, the Stop hook's skip, the reviewer's shell hook and when `npm run dev` installs. No coverage measure.
5. End to end: Playwright in Chrome (`e2e/`), against its own servers on ports 8001 and 5174 and its own database

Each part runs even if an earlier one fails, and `npm test` exits with 1 if any of them fails. The summary at the end says which parts passed. Don't leave a `.only` in a test: Vitest and Playwright treat it as a failure, and `node --test` ignores it. To run one part on its own: `npm test --workspace frontend` (type check and Vitest, with coverage), `uv run pytest` (add `--cov` for coverage), `node --test scripts/*.test.mjs` or `npx playwright test`.

A unit test that fails only because it took a second or more may have met a busy computer: run that part again on its own. If it passes there, say so in `docs/STATUS.md`. If it's slow again, make the test faster.

When a test stands in for a library, such as Supabase's client or PyJWT's key fetch, fake what's beneath it, such as the network, so the library's own code still runs. Where that can't be done, read what the library does in its source (`node_modules`, `.venv`), when something fails as well as when it works, and make the stand-in do the same. On the `multi-user` change, stand-ins written from what a library was assumed to do hid a real bug and made the review report one that wasn't there.

When you change something every screen shows, such as the shell, the rail or the top bar, run `npx playwright test e2e/09-console.spec.ts` before the full check. A test that scans only the new piece with axe misses what it does to the page around it.

Update `docs/STATUS.md` when you finish a piece of work
