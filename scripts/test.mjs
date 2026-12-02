#!/usr/bin/env node
// `npm test`: runs every test, in four parts, and fails if any test fails.
//
//   1. The frontend's type check (tsc).
//   2. The frontend's unit tests (Vitest), with at least 80% coverage.
//   3. The backend's tests (pytest), with at least 80% coverage.
//   4. End to end: the Playwright tests, the whole app in Chrome.
//
// `npm test` installs whatever is missing first (the `pretest` script).

import { runParts, TEST_PARTS } from './parts.mjs';

runParts('npm test', TEST_PARTS);
