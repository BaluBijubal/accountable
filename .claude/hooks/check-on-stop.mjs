#!/usr/bin/env node
// Claude Code's Stop hook (.claude/settings.json): when Claude finishes a turn, this runs
// `npm run check:quick`. If a check fails, Claude is sent back once with what failed, to fix it.
//
// Once only: when Claude stops again after being sent back, Claude Code marks the stop with
// `stop_hook_active`, and this lets it stop without running the checks, so it can't loop forever.

import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const LOG = path.join(ROOT, 'node_modules', '.cache', 'check-on-stop', 'check-quick.log');
const MAX_LINES = 120;

const input = JSON.parse(readFileSync(0, 'utf8') || '{}');
if (input.stop_hook_active) process.exit(0);

const run = spawnSync('npm run check:quick 2>&1', {
  cwd: ROOT,
  shell: true,
  encoding: 'utf8',
  maxBuffer: 64 * 1024 * 1024,
  env: { ...process.env, FORCE_COLOR: '0', NO_COLOR: '1' },
});
if (run.status === 0) process.exit(0);

const output = (run.stdout ?? '') + (run.error ? `\nCouldn't run npm run check:quick: ${run.error.message}\n` : '');
mkdirSync(path.dirname(LOG), { recursive: true });
writeFileSync(LOG, output);

/** The output of each part, by name, from the `=== name ===` headings that scripts/parts.mjs prints. */
function sections(text) {
  const parts = new Map();
  const pieces = text.split(/^=== (.+) ===$/m);
  for (let i = 1; i < pieces.length; i += 2) parts.set(pieces[i], pieces[i + 1].replace(/^(?:\r?\n)+/, '').trimEnd());
  return parts;
}

const lastLines = (text) => text.split(/\r?\n/).slice(-MAX_LINES).join('\n');
const parts = sections(output);
const summary = parts.get('Summary');
const failed = summary ? [...summary.matchAll(/^\s*FAILED\s+(.+?)\s{2,}\S+$/gm)].map((m) => m[1]) : [];
const details = failed.length
  ? failed.map((name) => `--- ${name} ---\n${lastLines(parts.get(name) ?? '')}`).join('\n\n')
  : lastLines(output);

const reason = [
  `npm run check:quick failed${failed.length ? `: ${failed.join(', ')}` : ''}. Fix what it found, then run npm run check:quick again to confirm.`,
  "Don't weaken a rule, skip a file or add a disable comment to get past a check (AGENTS.md).",
  `The full output is in ${path.relative(ROOT, LOG)}.`,
  summary ? `\n${summary}` : '',
  `\n${details}`,
].join('\n');

console.log(
  JSON.stringify({
    decision: 'block',
    reason,
    systemMessage: `npm run check:quick failed${failed.length ? `: ${failed.join(', ')}` : ''}. Claude is fixing it.`,
  }),
);
