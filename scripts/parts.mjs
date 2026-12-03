// The parts that `npm test` and `npm run check` are made of, and how they're run.
//
// A run installs whatever is missing first, then runs each part even when an earlier one fails, so
// one run shows every failure. At the end a summary says which parts passed, and the exit code is 1
// if any part failed.

import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const IS_WINDOWS = process.platform === 'win32';

// From before it installs until it ends, a run keeps a file here named after its process id, so the
// Stop hook can see that a check is already running. The run rewrites its file every 30 seconds,
// however long a part takes. A killed run stops rewriting it, and Windows soon reuses process ids,
// so a file that hasn't been rewritten for 2 minutes is ignored.
export const RUNS = path.join(ROOT, 'node_modules', '.cache', 'check-runs');
const REWRITE_EVERY_MS = 30 * 1000;
export const STALE_AFTER_MS = 2 * 60 * 1000;

/** What a run does first. It uses only Node's own modules, since nothing may be installed yet. */
const INSTALL = { name: 'Install', cwd: '.', command: 'node', args: ['scripts/dev.mjs', '--install-only'] };

/** Every test, with the unit tests' coverage, which must be at least 80%. */
export const TEST_PARTS = [
  { name: 'Frontend: type check', cwd: 'frontend', command: 'npx', args: ['tsc', '--noEmit'] },
  { name: 'Frontend: Vitest', cwd: 'frontend', command: 'npx', args: ['vitest', 'run', '--coverage'] },
  { name: 'Backend: pytest', cwd: '.', command: 'uv', args: ['run', 'pytest', '--cov'] },
  { name: 'Scripts: node --test', cwd: '.', command: 'node', args: ['--test', 'scripts/*.test.mjs'] },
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

// Not spawnSync: the run must stay free to rewrite its file while a part runs.
function runPart(part) {
  console.log(`\n=== ${part.name} ===\n`);
  const started = Date.now();
  return new Promise((resolve) => {
    const finish = (passed) => resolve({ name: part.name, passed, time: duration(Date.now() - started) });
    const child = spawn(...viaShell(part.command, part.args), {
      cwd: path.join(ROOT, part.cwd),
      stdio: 'inherit',
      shell: IS_WINDOWS,
    });
    child.on('error', (error) => {
      console.error(`Couldn't start "${part.command}": ${error.message}`);
      finish(false);
    });
    child.on('close', (code) => finish(code === 0));
  });
}

/**
 * Marks this process as running `command` until it exits, rewriting its file in `runs` every
 * `rewriteEveryMs`, and gives back a function that stops it sooner.
 */
export function markRunning(command, runs = RUNS, rewriteEveryMs = REWRITE_EVERY_MS) {
  const file = path.join(runs, String(process.pid));
  const write = () => {
    mkdirSync(runs, { recursive: true });
    writeFileSync(file, command);
  };
  write();
  const timer = setInterval(() => {
    try {
      write();
    } catch {
      // The next rewrite tries again.
    }
  }, rewriteEveryMs).unref();
  const stop = () => {
    clearInterval(timer);
    rmSync(file, { force: true });
  };
  process.on('exit', stop);
  return stop;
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

/** The commands running now, such as `npm run check`, by the files their runs keep in `runs`. */
export function runsInProgress(runs = RUNS) {
  if (!existsSync(runs)) return [];
  return readdirSync(runs)
    .map((name) => commandStillRunning(path.join(runs, name)))
    .filter((command) => command !== null);
}

/**
 * Marks the run, installs whatever is missing, runs the parts in order, sums them up under
 * `command`, and exits with 1 if any failed. The tests pass their own `install` and `runs`.
 */
export async function runParts(command, parts, { install = INSTALL, runs = RUNS } = {}) {
  markRunning(command, runs);
  // Ctrl+C, or closing the terminal, ends the run through process.exit, which takes its file.
  for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) {
    process.on(signal, () => process.exit(128 + os.constants.signals[signal]));
  }
  if (!(await runPart(install)).passed) {
    console.log(`\n${command} stopped: installing what's missing failed. The messages above say why.\n`);
    process.exit(1);
  }
  const results = [];
  for (const part of parts) results.push(await runPart(part));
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
