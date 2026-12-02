#!/usr/bin/env node
// Claude Code's PreToolUse hook (.claude/settings.json): blocks any edit to a file named .env,
// which holds this project's secrets. Only a person edits it.
//
// The file tools (Edit, Write, MultiEdit, NotebookEdit) are blocked by the path they're given, or
// the file it links to. A shell command (Bash, PowerShell) is blocked when it names .env and could
// write a file: a redirect, or a command that writes, copies, moves or deletes files. That second
// check is a pattern match on the command line, so it can't see a program that writes .env
// without naming it.

import { realpathSync, readFileSync } from 'node:fs';
import path from 'node:path';

const FILE_TOOLS = new Set(['Edit', 'Write', 'MultiEdit', 'NotebookEdit']);
const SHELL_TOOLS = new Set(['Bash', 'PowerShell']);

// .env as a path of its own, not .env.example, .envrc, $env: or process.env.
const NAMES_ENV = /(?<![\w.$-])\.env(?![\w.-])/i;
const REDIRECTS_TO_ENV = />\s*['"]?[^\s'"|;&<>]*(?<![\w.$-])\.env(?![\w.-])/i;
// Commands that write, copy, move or delete files, or run code that could.
const WRITERS = new RegExp(
  '(?<![\\w-])(?:' +
    [
      'tee|sed|perl|awk|gawk|cp|mv|rm|ln|rsync|install|dd|truncate|touch|unlink|shred',
      'python\\d*(?:\\.\\d+)?|py|node|deno|bun|ruby|php',
      'git\\s+(?:checkout|restore|rm|mv)',
      'set-content|add-content|out-file|new-item|remove-item|clear-content|copy-item|move-item|rename-item|tee-object',
      'ac|ni|ri|del|erase|copy|cpi|move|mi|ren|rni|clc',
    ].join('|') +
    ')(?![\\w-])|\\[(?:system\\.)?io\\.file\\]::',
  'i',
);

function deny(reason) {
  console.log(
    JSON.stringify({
      hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'deny', permissionDecisionReason: reason },
    }),
  );
  process.exit(0);
}

/** The file's own name, as Windows would write it: no trailing dots or spaces, no :stream. */
function fileName(filePath) {
  const name = filePath.split(/[\\/]/).pop() ?? '';
  return process.platform === 'win32' ? name.replace(/:.*$/, '').replace(/[. ]+$/, '') : name;
}

function isEnv(filePath, cwd) {
  if (fileName(filePath).toLowerCase() === '.env') return true;
  try {
    return fileName(realpathSync(path.resolve(cwd, filePath))).toLowerCase() === '.env';
  } catch {
    return false; // A new file, so it can't be a link to .env.
  }
}

const REASON =
  ".env holds this project's secrets, and only a person edits it (.claude/hooks/protect-env.mjs). " +
  'If it needs a change, tell the user what to change and why.';

let input;
try {
  input = JSON.parse(readFileSync(0, 'utf8'));
} catch {
  console.error("protect-env.mjs couldn't read what the tool was about to do, so it was blocked to be safe.");
  process.exit(2);
}
const { tool_name: tool, tool_input: args = {}, cwd = process.cwd() } = input;

if (FILE_TOOLS.has(tool)) {
  const filePath = args.file_path ?? args.notebook_path ?? '';
  if (filePath && isEnv(filePath, cwd)) deny(`Blocked: ${REASON}`);
}

if (SHELL_TOOLS.has(tool)) {
  const command = String(args.command ?? '');
  if (REDIRECTS_TO_ENV.test(command) || (NAMES_ENV.test(command) && WRITERS.test(command))) {
    deny(`Blocked: this command names .env and could change it. ${REASON}`);
  }
}
