#!/usr/bin/env node
// `npm run check`: every check, and fails if any of them fails.
//
//   - Formatting: Prettier for the frontend, the end-to-end tests and the scripts; ruff format for the backend.
//   - Lint rules: ESLint and ruff check, including a complexity of at most 15 per function.
//   - Types: tsc for the frontend (part of the tests) and ty for the backend.
//   - Secrets: gitleaks, over every commit and the files on disk.
//   - Every test, as `npm test` runs them, with at least 80% unit test coverage.
//
// `--quick` (`npm run check:quick`) leaves out the end-to-end tests.
// It installs whatever is missing first (the `precheck` and `precheck:quick` scripts).

import { runParts, STATIC_PARTS, TEST_PARTS } from './parts.mjs';

const quick = process.argv.includes('--quick');
const tests = quick ? TEST_PARTS.filter((part) => !part.endToEnd) : TEST_PARTS;
runParts(quick ? 'npm run check:quick' : 'npm run check', [...STATIC_PARTS, ...tests]);
