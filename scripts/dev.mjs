#!/usr/bin/env node
// `npm run dev`: installs whatever is missing, starts the backend in local mode and the
// frontend together, and opens the dashboard in the browser. Local mode keeps the data in
// SQLite on this computer and signs in with the stand-in, never Supabase (RN1, SI6). `--install-only` stops after
// installing, which is what `npm test` and the checks do first (scripts/parts.mjs).
//
// This runs before `npm install`, so it uses only Node's own modules.

import { spawn, spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const IS_WINDOWS = process.platform === 'win32';
const API_PORT = 8000;
const WEB_PORT = 5173;
const APP_URL = `http://localhost:${WEB_PORT}`;
const HEALTH_URL = `http://127.0.0.1:${API_PORT}/api/health`;
const installOnly = process.argv.includes('--install-only');

const say = (line = '') => console.log(line);
function stop(message) {
  console.error(`\n${message}\n`);
  process.exit(1);
}

// 1. Node 24 or later, and uv.
const nodeMajor = Number(process.versions.node.split('.')[0]);
if (nodeMajor < 24) {
  stop(
    `Accountable needs Node.js 24 or later, and this is Node.js ${process.versions.node}.\n` +
      `Install the current LTS from https://nodejs.org, then run npm run dev again.\n` +
      `docs/STATUS.md has the details.`,
  );
}
// On Windows, npm and uv are found through the shell. Our arguments are fixed, so they're joined
// into one command line there rather than passed separately, which Node warns against.
const viaShell = (command, args) => (IS_WINDOWS ? [[command, ...args].join(' '), []] : [command, args]);

const uvCheck = spawnSync(...viaShell('uv', ['--version']), { stdio: 'ignore', shell: IS_WINDOWS });
if (uvCheck.error || uvCheck.status !== 0) {
  stop(
    `Accountable needs uv, which runs its Python backend, and it isn't installed.\n` +
      `Install it from https://docs.astral.sh/uv/getting-started/installation/, open a new terminal, then run npm run dev again.\n` +
      `docs/STATUS.md has the details.`,
  );
}

// 2. Install what's missing.
function run(command, args) {
  const result = spawnSync(...viaShell(command, args), { cwd: ROOT, stdio: 'inherit', shell: IS_WINDOWS });
  if (result.status !== 0) stop(`"${command} ${args.join(' ')}" failed. The messages above say why.`);
}
// npm writes node_modules/.package-lock.json at the end of an install. node_modules alone isn't
// enough to go by: a check makes node_modules/.cache/check-runs/ before it installs.
if (!existsSync(path.join(ROOT, 'node_modules', '.package-lock.json'))) {
  say("Installing the frontend's packages. This needs the internet once, and takes a minute or two.");
  run('npm', ['install']);
}
run('uv', ['sync', '--quiet']);
if (installOnly) process.exit(0);

// 3. Already running? Or a port taken by something else?
async function accountableIsRunning() {
  try {
    const reply = await fetch(HEALTH_URL, { signal: AbortSignal.timeout(1500) });
    const body = await reply.json();
    return body?.app === 'accountable';
  } catch {
    return false;
  }
}

function portAnswers(port, host) {
  return new Promise((resolve) => {
    const socket = net.connect({ port, host });
    const done = (answer) => {
      socket.destroy();
      resolve(answer);
    };
    socket.setTimeout(800, () => done(false));
    socket.once('connect', () => done(true));
    socket.once('error', () => done(false));
  });
}
const portInUse = async (port) => (await portAnswers(port, '127.0.0.1')) || (await portAnswers(port, '::1'));

function openBrowser(url) {
  const [command, args] = IS_WINDOWS
    ? ['cmd', ['/c', 'start', '""', url]]
    : process.platform === 'darwin'
      ? ['open', [url]]
      : ['xdg-open', [url]];
  const child = spawn(command, args, { stdio: 'ignore', detached: true, windowsVerbatimArguments: IS_WINDOWS });
  child.on('error', () => say(`Open ${url} in your browser.`));
  child.unref();
}

if (await accountableIsRunning()) {
  say(`Accountable is already running. Opening ${APP_URL}`);
  openBrowser(APP_URL);
  process.exit(0);
}
for (const [port, what] of [
  [API_PORT, 'the backend'],
  [WEB_PORT, 'the frontend'],
]) {
  if (await portInUse(port)) {
    stop(
      `Port ${port} is in use by another program, and Accountable needs it for ${what}.\n` +
        `Close that program, or stop whatever is using port ${port}, then run npm run dev again.`,
    );
  }
}

// 4. Start both servers, with their output marked [api] and [web].
const children = [];
let stopping = false;

function start(tag, command, args, extraEnv = {}) {
  const child = spawn(...viaShell(command, args), {
    cwd: ROOT,
    env: { ...process.env, ...extraEnv, FORCE_COLOR: '1' },
    shell: IS_WINDOWS,
    // On Mac and Linux each server gets its own process group, so stopping it stops its children too.
    detached: !IS_WINDOWS,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  const prefix = (stream, out) => {
    let partial = '';
    stream.on('data', (chunk) => {
      const lines = (partial + chunk.toString()).split(/\r?\n/);
      partial = lines.pop() ?? '';
      for (const line of lines) out.write(`[${tag}] ${line}\n`);
    });
    stream.on('end', () => partial && out.write(`[${tag}] ${partial}\n`));
  };
  prefix(child.stdout, process.stdout);
  prefix(child.stderr, process.stderr);
  child.on('exit', (code) => {
    if (stopping) return;
    say(`\n[${tag}] stopped unexpectedly. Stopping Accountable.`);
    shutDown(code || 1);
  });
  children.push(child);
  return child;
}

function kill(child) {
  if (child.exitCode !== null || !child.pid) return;
  if (IS_WINDOWS) {
    // uv and npm each start further processes; /T stops the whole tree.
    spawnSync('taskkill', ['/pid', String(child.pid), '/T', '/F'], { stdio: 'ignore' });
  } else {
    try {
      process.kill(-child.pid, 'SIGTERM');
    } catch {
      /* already gone */
    }
  }
}

function shutDown(code = 0) {
  if (stopping) return;
  stopping = true;
  for (const child of children) kill(child);
  process.exit(code);
}
process.on('SIGINT', () => shutDown(0));
process.on('SIGTERM', () => shutDown(0));
process.on('exit', () => {
  if (!stopping) for (const child of children) kill(child);
});

say('Starting Accountable...');
start('api', 'uv', ['run', 'uvicorn', 'accountable.app:app', '--host', '127.0.0.1', '--port', String(API_PORT)], {
  ACCOUNTABLE_MODE: 'local',
});
start('web', 'npm', ['run', 'dev', '--workspace', 'frontend', '--', '--port', String(WEB_PORT), '--strictPort'], {
  ACCOUNTABLE_API_PORT: String(API_PORT),
});

// 5. Wait up to 60 seconds for both to answer, then open the browser.
async function answers(url) {
  try {
    const reply = await fetch(url, { signal: AbortSignal.timeout(1500) });
    return reply.ok;
  } catch {
    return false;
  }
}
const deadline = Date.now() + 60_000;
let ready = false;
while (Date.now() < deadline && !stopping) {
  const web = (await answers(`http://127.0.0.1:${WEB_PORT}/`)) || (await answers(`http://[::1]:${WEB_PORT}/`));
  if (web && (await accountableIsRunning())) {
    ready = true;
    break;
  }
  await new Promise((resolve) => setTimeout(resolve, 500));
}
if (!ready) {
  console.error("\nAccountable didn't start within 60 seconds. The [api] and [web] messages above say why.");
  shutDown(1);
} else {
  say(`\nAccountable is running at ${APP_URL}`);
  say('Press Ctrl+C to stop it.\n');
  openBrowser(APP_URL);
}
