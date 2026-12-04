#!/usr/bin/env node
// `npm start`: runs the built app on this computer the way Render runs it, to try it before a
// deploy (RN7). It installs whatever is missing, builds the frontend, reads the settings from the
// project's env file with Node's own process.loadEnvFile(), then starts one server at
// http://127.0.0.1:8080 that serves the frontend and the API. It signs in with Supabase and keeps
// the data in Postgres on Supabase. Ctrl+C stops it.
//
// It uses only what comes with Node, since it may run before `npm install`.

import { spawn, spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const IS_WINDOWS = process.platform === 'win32';
const PORT = 8080;
const SETTINGS_FILE = path.join(ROOT, '.env');
const SETTINGS = ['DATABASE_URL', 'SUPABASE_URL', 'SUPABASE_PUBLISHABLE_KEY'];

const say = (line = '') => console.log(line);
function stop(message) {
  console.error(`\n${message}\n`);
  process.exit(1);
}

// On Windows, npm and uv are found through the shell. The arguments are fixed, so they're joined
// into one command line there rather than passed separately, which Node warns against.
const viaShell = (command, args) => (IS_WINDOWS ? [[command, ...args].join(' '), []] : [command, args]);

function run(command, args) {
  const result = spawnSync(...viaShell(command, args), { cwd: ROOT, stdio: 'inherit', shell: IS_WINDOWS });
  if (result.status !== 0) stop(`"${command} ${args.join(' ')}" failed. The messages above say why.`);
}

// 1. Install what's missing (dev.mjs checks Node and uv first), then build the frontend.
run('node', ['scripts/dev.mjs', '--install-only']);
say('Building the frontend...');
run('npm', ['run', 'build']);

// 2. The settings, from the env file. A setting already in the shell wins over the file's.
if (existsSync(SETTINGS_FILE)) process.loadEnvFile(SETTINGS_FILE);
const missing = SETTINGS.filter((name) => !process.env[name]?.trim());
if (missing.length > 0) {
  stop(
    `npm start needs ${missing.join(', ')}, and ${missing.length === 1 ? "it isn't" : "they aren't"} set.\n` +
      `Copy .env.example to .env in the project's folder and fill in the values from Supabase.\n` +
      `docs/STATUS.md has the steps.`,
  );
}

// 3. Is the port free?
function portAnswers(host) {
  return new Promise((resolve) => {
    const socket = net.connect({ port: PORT, host });
    const done = (answer) => {
      socket.destroy();
      resolve(answer);
    };
    socket.setTimeout(800, () => done(false));
    socket.once('connect', () => done(true));
    socket.once('error', () => done(false));
  });
}
if ((await portAnswers('127.0.0.1')) || (await portAnswers('::1'))) {
  stop(
    `Port ${PORT} is in use by another program, and npm start needs it.\n` +
      `Close that program, or stop whatever is using port ${PORT}, then run npm start again.`,
  );
}

// 4. Start the built app: no ACCOUNTABLE_MODE, so the backend is the built app, not local mode.
const env = { ...process.env };
delete env.ACCOUNTABLE_MODE;
say(`\nStarting Accountable at http://127.0.0.1:${PORT}. It runs the migrations first.`);
say('Press Ctrl+C to stop it.\n');
const server = spawn(
  ...viaShell('uv', ['run', 'uvicorn', 'accountable.app:app', '--host', '127.0.0.1', '--port', String(PORT)]),
  { cwd: ROOT, env, stdio: 'inherit', shell: IS_WINDOWS },
);
// Ctrl+C reaches the server too, which stops by itself; this waits for it.
process.on('SIGINT', () => {});
process.on('SIGTERM', () => server.kill('SIGTERM'));
server.on('exit', (code) => process.exit(code ?? 0));
