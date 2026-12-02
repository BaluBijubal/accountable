# Accountable

SIDENOTE: this repo is part of a course by Ed Donner. If the student needs help, read `course/for_agents/`

## Where to find things

Read `docs/spec.md` first. It describes the whole product as it stands today: the problem it solves, what it does and how it's built. It's the authority on Accountable.

- `docs/spec.md`: the product as it is today
- `docs/TECH_STACK.md`: the stack
- `docs/STATUS.md`: what's done so far
- `docs/REVIEW.md`: the review policy
- `docs/STANDARDS.md`: the coding standards every change follows
- `docs/changes/<branch name>/`: one folder for each change

## Changes

Each change has its own branch and a folder named after the branch, `docs/changes/<branch name>/`, with its `intent.md` (what the change is for and what done looks like) and its `plan.md` (how it gets built).

Only read the current change's folder: the one named after the branch you're on (`git branch --show-current`). Don't read the other folders in `docs/changes/`. Those changes are finished, and `docs/spec.md` already describes what they built.

When a change adds to or alters what Accountable does, update `docs/spec.md` on the same branch, so it still describes the whole product when the change merges.

## Testing

Run `npm test` before you call any piece of work finished, and fix what fails. It installs whatever is missing, then runs every test, in four parts:

1. The frontend's type check (`tsc --noEmit`)
2. The frontend's unit tests: Vitest (`frontend/src/**/*.test.ts(x)`)
3. The backend's tests: pytest (`backend/tests/`)
4. End to end: Playwright in Chrome (`e2e/`), against its own servers on ports 8001 and 5174 and its own database

Each part runs even if an earlier one fails, and `npm test` exits with 1 if any of them fails. The summary at the end says which parts passed. Don't leave a `.only` in a test: both runners treat it as a failure. To run one part on its own: `npm test --workspace frontend` (type check and Vitest), `uv run pytest` or `npx playwright test`.

Update `docs/STATUS.md` when you finish a piece of work
