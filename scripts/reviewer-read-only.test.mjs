// Tests for the reviewer subagent's shell hook (.claude/hooks/reviewer-read-only.mjs), which lets
// only commands that read run. Each case runs the hook as Claude Code does, with the command line
// on its input. Run by `node --test`.

import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const HOOK = path.join(ROOT, '.claude', 'hooks', 'reviewer-read-only.mjs');
const run = promisify(execFile);

/** The hook's reason for blocking this command line, or null if it lets it run. */
async function reasonToBlock(command) {
  const hook = run(process.execPath, [HOOK], { encoding: 'utf8' });
  hook.child.stdin.end(JSON.stringify({ tool_input: { command } }));
  const { stdout } = await hook;
  return stdout.trim() === '' ? null : JSON.parse(stdout).hookSpecificOutput.permissionDecisionReason;
}

/** Each command line the hook blocks, with its reason, or lets run, as null. */
async function verdicts(commands) {
  const reasons = await Promise.all(commands.map(reasonToBlock));
  return Object.fromEntries(commands.map((command, i) => [command, reasons[i]]));
}

test('lets sed print lines, as the reviewer did in both reviews of the multi-user branch', async () => {
  const reading = [
    'sed -n 150,200p "C:/Users/someone/projects/accountable/docs/review.diff"',
    'sed -n 85,125p backend/accountable/dashboard.py; cat render.yaml scripts/start.mjs',
    "sed -n '1,5p;10p' backend/accountable/app.py",
    "sed -n '/^## /p' docs/spec.md",
    "sed -n '/^def /,/^$/p' backend/accountable/auth.py",
    "sed -n '$p' docs/STATUS.md",
    'sed 20q docs/STATUS.md',
    'git diff main...HEAD | sed -n 1,40p',
    "sed -nE -e 1,5p -e '/def (sign|token)/p' backend/accountable/auth.py",
    'sed -ne 1,5p backend/accountable/app.py',
  ];
  const allowed = Object.fromEntries(reading.map((command) => [command, null]));
  assert.deepEqual(await verdicts(reading), allowed);
});

test('blocks sed that writes, edits in place, runs a command or reads another file', async () => {
  const changing = [
    'sed -i s/a/b/ backend/accountable/app.py',
    'sed -ni 1p backend/accountable/app.py',
    'sed --in-place=.bak 1p backend/accountable/app.py',
    "sed -n '1,5w copy.py' backend/accountable/app.py",
    "sed -n '1p;w copy.py' backend/accountable/app.py",
    "sed 's/a/b/e' backend/accountable/app.py",
    "sed -n 's/a/b/p' backend/accountable/app.py",
    "sed -n '1r secrets.txt' backend/accountable/app.py",
    'sed -f edits.sed backend/accountable/app.py',
    'sed -ne 1p -i backend/accountable/app.py',
    "sed -ne '1p' -e 'w copy.py' backend/accountable/app.py",
    "sed -n '1{p}' backend/accountable/app.py",
    'sed -n 1,5p backend/accountable/app.py > copy.py',
  ];
  const reasons = await verdicts(changing);
  for (const command of changing) assert.ok(reasons[command], `${command} should be blocked`);
});

test('blocks sed from reading .env, as it does every other reader', async () => {
  const reasons = await verdicts(['sed -n 1,5p .env', "sed -n '1p' frontend/.env", 'sed -n 1p .e*']);
  for (const [command, reason] of Object.entries(reasons)) assert.match(reason ?? '', /\.env|\.e\*/, command);
});

test("still lets git's reading commands run and blocks the rest", async () => {
  const reasons = await verdicts([
    'git diff main...HEAD -- backend/',
    'git log --oneline -5',
    'git commit -m "review"',
    'cat .env',
    'grep -r token .',
    'cat app.py > copy.py',
    'node -e "1"',
  ]);
  const blocked = Object.keys(reasons).filter((command) => reasons[command] !== null);
  assert.deepEqual(blocked, [
    'git commit -m "review"',
    'cat .env',
    'grep -r token .',
    'cat app.py > copy.py',
    'node -e "1"',
  ]);
});

test('tells the reviewer it may print lines with sed -n when it blocks a command', async () => {
  assert.match((await reasonToBlock('awk 1 docs/spec.md')) ?? '', /sed -n/);
});
