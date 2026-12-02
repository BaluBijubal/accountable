// The parts that `npm test` and `npm run check` are made of, and how they're run.
//
// Each part runs even when an earlier one fails, so one run shows every failure. At the end a
// summary says which parts passed, and the exit code is 1 if any part failed.

import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const IS_WINDOWS = process.platform === 'win32';

// While a run lasts, it keeps a file here named after its process id, so the Stop hook can see
// that a check is already running. A killed run leaves its file behind, and Windows soon reuses
// process ids, so a file older than any run is ignored.
const RUNS = path.join(ROOT, 'node_modules', '.cache', 'check-runs');
const STALE_AFTER_MS = 30 * 60 * 1000;

/** Every test, with the unit tests' coverage, which must be at least 80%. */
export const TEST_PARTS = [
  { name: 'Frontend: type check', cwd: 'frontend', command: 'npx', args: ['tsc', '--noEmit'] },
  { name: 'Frontend: Vitest', cwd: 'frontend', command: 'npx', args: ['vitest', 'run', '--coverage'] },
  { name: 'Backend: pytest', cwd: '.', command: 'uv', args: ['run', 'pytest', '--cov'] },
  { name: 'End to end: Playwright', cwd: '.', command: 'npx', args: ['playwright', 'test'], endToEnd: true },
];

/** Formatting, lint rules, the backend's types and secrets. */
export const STATIC_PARTS = [
  { name: 'Frontend: Prettier', cwd: '.', command: 'npx', args: ['prettier', '--check', '.'] },
  { name: 'Frontend: ESLint', cwd: '.', command: 'npx', args: ['eslint', '.', '--max-warnings', '0'] },
  { name: 'Backend: ruff format', cwd: '.', command: 'uv', args: ['run', 'ruff', 'format', '--check'] },
  { name: 'Backend: ruff check', cwd: '.', command: 'uv', args: ['run', 'ruff', 'check'] },
  { name: 'Backend: ty', cwd: '.', command: 'uv', args: ['run', 'ty', 'check'] },
  { name: 'Secrets: gitleaks', cwd: '.', command: 'node', args: ['scripts/gitleaks.mjs'] },
];

// On Windows, npx and uv are found through the shell. The arguments are fixed, so they're
// joined into one command line there rather than passed separately, which Node warns against.
const viaShell = (command, args) => (IS_WINDOWS ? [[command, ...args].join(' '), []] : [command, args]);

function duration(ms) {
  const seconds = Math.round(ms / 1000);
  return seconds < 60 ? `${seconds}s` : `${Math.floor(seconds / 60)}m ${String(seconds % 60).padStart(2, '0')}s`;
}

function runPart(part) {
  console.log(`\n=== ${part.name} ===\n`);
  const started = Date.now();
  const run = spawnSync(...viaShell(part.command, part.args), {
    cwd: path.join(ROOT, part.cwd),
    stdio: 'inherit',
    shell: IS_WINDOWS,
  });
  if (run.error) console.error(`Couldn't start "${part.command}": ${run.error.message}`);
  return { name: part.name, passed: !run.error && run.status === 0, time: duration(Date.now() - started) };
}

function markRunning(command) {
  mkdirSync(RUNS, { recursive: true });
  const file = path.join(RUNS, String(process.pid));
  writeFileSync(file, command);
  process.on('exit', () => rmSync(file, { force: true }));
}

function isAlive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return error.code === 'EPERM';
  }
}

/** The command a run's file names, or null once that run has ended. */
function commandStillRunning(file) {
  try {
    const fresh = Date.now() - statSync(file).mtimeMs < STALE_AFTER_MS;
    if (fresh && isAlive(Number(path.basename(file)))) return readFileSync(file, 'utf8');
    rmSync(file, { force: true });
  } catch {
    // The run ended and took its file while this looked.
  }
  return null;
}

/** The commands running now, such as `npm run check`, by the files their runs keep. */
export function runsInProgress() {
  if (!existsSync(RUNS)) return [];
  return readdirSync(RUNS)
    .map((name) => commandStillRunning(path.join(RUNS, name)))
    .filter((command) => command !== null);
}

/** Runs the parts in order, sums them up under `command`, and exits with 1 if any failed. */
export function runParts(command, parts) {
  markRunning(command);
  const results = parts.map(runPart);
  const width = Math.max(...results.map((r) => r.name.length));
  console.log('\n=== Summary ===\n');
  for (const r of results) console.log(`  ${r.passed ? 'passed' : 'FAILED'}  ${r.name.padEnd(width)}  ${r.time}`);
  const failed = results.filter((r) => !r.passed);
  if (failed.length) {
    console.log(`\n${command} failed: ${failed.map((r) => r.name).join(', ')}. The messages above say why.\n`);
    process.exit(1);
  }
  console.log(`\n${command} passed: every part.\n`);
}
