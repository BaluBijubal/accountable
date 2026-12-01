#!/usr/bin/env node
// `npm test`: runs every test, in four parts, and fails if any test fails.
//
//   1. The frontend's type check (tsc).
//   2. The frontend's unit tests (Vitest).
//   3. The backend's tests (pytest).
//   4. End to end: the Playwright tests, the whole app in Chrome.
//
// Each part runs even when an earlier one fails, so one run shows every failure. At the end a
// summary says which parts passed, and the exit code is 1 if any part failed.
// `npm test` installs whatever is missing first (the `pretest` script).

import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const IS_WINDOWS = process.platform === 'win32';

const PARTS = [
  { name: 'Frontend: type check', cwd: 'frontend', command: 'npx', args: ['tsc', '--noEmit'] },
  { name: 'Frontend: Vitest', cwd: 'frontend', command: 'npx', args: ['vitest', 'run'] },
  { name: 'Backend: pytest', cwd: '.', command: 'uv', args: ['run', 'pytest'] },
  { name: 'End to end: Playwright', cwd: '.', command: 'npx', args: ['playwright', 'test'] },
];

// On Windows, npx and uv are found through the shell. The arguments are fixed, so they're
// joined into one command line there rather than passed separately, which Node warns against.
const viaShell = (command, args) => (IS_WINDOWS ? [[command, ...args].join(' '), []] : [command, args]);

function duration(ms) {
  const seconds = Math.round(ms / 1000);
  return seconds < 60 ? `${seconds}s` : `${Math.floor(seconds / 60)}m ${String(seconds % 60).padStart(2, '0')}s`;
}

const results = [];
for (const part of PARTS) {
  console.log(`\n=== ${part.name} ===\n`);
  const started = Date.now();
  const run = spawnSync(...viaShell(part.command, part.args), {
    cwd: path.join(ROOT, part.cwd),
    stdio: 'inherit',
    shell: IS_WINDOWS,
  });
  if (run.error) console.error(`Couldn't start "${part.command}": ${run.error.message}`);
  results.push({ name: part.name, passed: !run.error && run.status === 0, time: duration(Date.now() - started) });
}

const width = Math.max(...results.map((r) => r.name.length));
console.log('\n=== Summary ===\n');
for (const r of results) console.log(`  ${r.passed ? 'passed' : 'FAILED'}  ${r.name.padEnd(width)}  ${r.time}`);
const failed = results.filter((r) => !r.passed);
if (failed.length) {
  console.log(`\nnpm test failed: ${failed.map((r) => r.name).join(', ')}. The messages above say why.\n`);
  process.exit(1);
}
console.log('\nnpm test passed: every part.\n');
