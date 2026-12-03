// Tests for how a run of `npm test` or a check marks itself, and how the Stop hook
// (.claude/hooks/check-on-stop.mjs) tells that one is in progress. Run by `node --test`.

import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { afterEach, beforeEach, test } from 'node:test';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { markRunning, runsInProgress, STALE_AFTER_MS } from './parts.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PARTS = path.join(ROOT, 'scripts', 'parts.mjs');
const HOOK = path.join(ROOT, '.claude', 'hooks', 'check-on-stop.mjs');

// Each test gets its own folder inside the project, which git ignores, so that a part's `cwd`,
// which is relative to the project, can reach it on any drive.
let dir;
let runs;
beforeEach(() => {
  const cache = path.join(ROOT, 'node_modules', '.cache');
  mkdirSync(cache, { recursive: true });
  dir = mkdtempSync(path.join(cache, 'parts-test-'));
  runs = path.join(dir, 'runs');
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

/** A run's file, as a run of `command` by process `pid` would leave it, last written `ageMs` ago. */
function addRun(pid, command, ageMs = 0) {
  mkdirSync(runs, { recursive: true });
  const file = path.join(runs, String(pid));
  writeFileSync(file, command);
  const written = new Date(Date.now() - ageMs);
  utimesSync(file, written, written);
  return file;
}

/** The process id of a process that has ended. */
const endedPid = () => spawnSync(process.execPath, ['-e', '']).pid;

/** A script that calls `runParts` with `install` and `parts` made of scripts in the test's folder. */
function writeRunner(install, parts) {
  const step = (script) => ({ name: script, cwd: path.relative(ROOT, dir), command: 'node', args: [script] });
  const runner = path.join(dir, 'runner.mjs');
  writeFileSync(
    runner,
    `import { runParts } from ${JSON.stringify(pathToFileURL(PARTS).href)};\n` +
      `await runParts('npm test', ${JSON.stringify(parts.map(step))}, ` +
      `{ install: ${JSON.stringify(step(install))}, runs: ${JSON.stringify(runs)} });\n`,
  );
  return runner;
}

const runPartsWith = (install, parts) =>
  spawnSync(process.execPath, [writeRunner(install, parts)], { encoding: 'utf8', timeout: 30_000 });

/** A script that exits with 0 if a run's file is there, and writes `seen` in the test's folder. */
function writeProbe(name) {
  writeFileSync(
    path.join(dir, name),
    "import { readdirSync, writeFileSync } from 'node:fs';\n" +
      "writeFileSync('seen', '');\n" +
      "process.exit(readdirSync('runs').length === 1 ? 0 : 1);\n",
  );
}

test('nothing is running when there is no folder of runs', () => {
  assert.deepEqual(runsInProgress(runs), []);
});

test('a run whose process is alive is listed by its command', () => {
  addRun(process.pid, 'npm run check');
  assert.deepEqual(runsInProgress(runs), ['npm run check']);
});

test('a run whose process has ended is ignored, and its file removed', () => {
  const file = addRun(endedPid(), 'npm test');
  assert.deepEqual(runsInProgress(runs), []);
  assert.equal(existsSync(file), false);
});

test('a run not rewritten for 2 minutes is ignored, even when its process id is alive again', () => {
  const file = addRun(process.pid, 'npm test', STALE_AFTER_MS + 1000);
  assert.deepEqual(runsInProgress(runs), []);
  assert.equal(existsSync(file), false);
});

test('a file not named after a process id is ignored', () => {
  addRun('notes', 'npm test');
  assert.deepEqual(runsInProgress(runs), []);
});

test('a run in a process this user may not signal still counts', { skip: process.platform === 'win32' }, () => {
  // Process 1 is the system's own: signalling it fails with EPERM, unless the tests run as root.
  addRun(1, 'npm test');
  assert.deepEqual(runsInProgress(runs), ['npm test']);
});

test('a run rewrites its file while it lasts, even after it was taken as stale, and removes it when it stops', async () => {
  const stop = markRunning('npm test', runs, 20);
  const file = path.join(runs, String(process.pid));
  const old = new Date(Date.now() - STALE_AFTER_MS - 1000);
  utimesSync(file, old, old);
  assert.deepEqual(runsInProgress(runs), []);
  await sleep(100);
  assert.deepEqual(runsInProgress(runs), ['npm test']);
  stop();
  assert.equal(existsSync(file), false);
});

test('a run is marked before it installs, and its file is gone when it ends', () => {
  writeProbe('probe.mjs');
  const run = runPartsWith('probe.mjs', ['probe.mjs']);
  assert.equal(run.status, 0, run.stdout + run.stderr);
  assert.match(run.stdout, /npm test passed: every part/);
  assert.deepEqual(readdirSync(runs), []);
});

test('a run whose install fails runs no part and exits with 1', () => {
  writeFileSync(path.join(dir, 'fail.mjs'), 'process.exit(1);\n');
  writeProbe('probe.mjs');
  const run = runPartsWith('fail.mjs', ['probe.mjs']);
  assert.equal(run.status, 1, run.stdout + run.stderr);
  assert.match(run.stdout, /installing what's missing failed/);
  assert.equal(existsSync(path.join(dir, 'seen')), false);
  assert.deepEqual(readdirSync(runs), []);
});

// On Windows, Node can't send Ctrl+C to another process: it ends it outright.
test('Ctrl+C ends a run and takes its file with it', { skip: process.platform === 'win32' }, async () => {
  writeFileSync(path.join(dir, 'ok.mjs'), '');
  writeFileSync(path.join(dir, 'wait.mjs'), 'setTimeout(() => {}, 5000);\n');
  const run = spawn(process.execPath, [writeRunner('ok.mjs', ['wait.mjs'])], { stdio: 'ignore' });
  const deadline = Date.now() + 10_000;
  while (!(existsSync(runs) && readdirSync(runs).length) && Date.now() < deadline) await sleep(20);
  assert.equal(readdirSync(runs).length, 1);
  run.kill('SIGINT');
  const [code] = await once(run, 'exit');
  assert.equal(code, 130);
  assert.deepEqual(readdirSync(runs), []);
});

test('the Stop hook lets Claude stop without a check while a run is in progress', () => {
  // The hook looks in the real folder of runs. Under `npm test` that already holds the run itself,
  // and the file this adds keeps the hook from starting a check when the test runs on its own.
  const stop = markRunning('npm run check');
  try {
    const hook = spawnSync(process.execPath, [HOOK], { cwd: ROOT, input: '{}', encoding: 'utf8', timeout: 30_000 });
    assert.equal(hook.status, 0, hook.stdout + hook.stderr);
    assert.match(
      JSON.parse(hook.stdout).systemMessage,
      /^Skipped npm run check:quick: .*npm run check.* is running\.$/,
    );
  } finally {
    stop();
  }
});

test('the Stop hook lets Claude stop at once when it was already sent back', () => {
  const hook = spawnSync(process.execPath, [HOOK], {
    cwd: ROOT,
    input: JSON.stringify({ stop_hook_active: true }),
    encoding: 'utf8',
    timeout: 30_000,
  });
  assert.equal(hook.status, 0);
  assert.equal(hook.stdout, '');
});
