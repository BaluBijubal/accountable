#!/usr/bin/env node
// `npm test`: runs every test, in five parts, and fails if any test fails.
//
//   1. The frontend's type check (tsc).
//   2. The frontend's unit tests (Vitest), with at least 80% coverage.
//   3. The backend's tests (pytest), with at least 80% coverage.
//   4. The scripts' tests (node --test): which runs are in progress, the Stop hook's skip, and
//      what the reviewer's shell hook lets run.
//   5. End to end: the Playwright tests, the whole app in Chrome.
//
// `npm test` installs whatever is missing first (`runParts` in scripts/parts.mjs).

import { runParts, TEST_PARTS } from './parts.mjs';

await runParts('npm test', TEST_PARTS);
