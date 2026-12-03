#!/usr/bin/env node
// The reviewer subagent's PreToolUse hook (.claude/agents/reviewer.md): lets its shell commands only
// read. Claude Code can't limit a subagent's Bash to some commands through its tool list, so this
// hook reads each command line before it runs and blocks it unless every command in it is on the
// list below: git's reading subcommands, grep, find without its actions, and a few text tools.
// It also blocks a redirect into a file, a command run inside the line, and reading .env.
//
// It splits the line into commands and words the way a shell does, quotes included, but it's a
// guard against mistakes, not a sandbox: anything it doesn't recognise is blocked.

import { readFileSync } from 'node:fs';

const READERS = new Set([
  ...['git', 'grep', 'egrep', 'fgrep', 'find', 'ls', 'cat', 'head', 'tail', 'wc', 'sort', 'uniq', 'cut'],
  ...['tr', 'nl', 'diff', 'cmp', 'stat', 'cd', 'pwd', 'echo', 'printf', 'true', 'basename', 'dirname'],
  'realpath',
]);
const GIT_READERS = new Set([
  ...['diff', 'log', 'show', 'status', 'grep', 'blame', 'branch', 'merge-base', 'rev-parse', 'rev-list'],
  ...['ls-files', 'ls-tree', 'cat-file', 'shortlog', 'describe', 'show-ref', 'name-rev', 'diff-tree'],
  ...['range-diff', 'cherry', 'whatchanged'],
]);
// --no-index and --no-exclude-standard reach files git ignores, .env among them.
const GIT_RISKS = /^(?:--output.*|--no-index|--no-exclude-standard)$/;
// git grep -O opens the files it finds in a program.
const GIT_GREP_RISKS = /^(?:-[^-]*O.*|--open-files-in-pager.*)$/;
// git branch may only list. A name after one of the filters is what to list, not a branch to create.
const BRANCH_LISTING =
  /^(?:--show-current|-[arv]+|--all|--remotes|--verbose|--(?:no-)?column|--(?:no-)?color|--(?:sort|format)=.*)$/;
const BRANCH_FILTERS = /^(?:--list|-l|--(?:no-)?contains|--(?:no-)?merged|--points-at)(?:=.*)?$/;
const FIND_ACTIONS = /^-(?:delete|exec|execdir|ok|okdir|fprint|fprint0|fprintf|fls)$/;
const GREP_RECURSIVE = /^(?:-[^-]*[rRd].*|--recursive|--dereference-recursive|--directories.*)$/;
const SORT_WRITES = /^(?:-[^-]*o.*|--output.*|--compress-program.*)$/;

// .env as a path of its own, not .env.example or process.env, as in protect-env.mjs.
const NAMES_ENV = /(?<![\w.$-])\.env(?![\w.-])/i;
// An unquoted pattern starting with a dot, such as .e*, which the shell could expand to .env.
const DOT_PATTERN = /(?<![\w.-])\.[^/\s]*[*?[]/;
const QUOTED = /'[^']*'|"(?:[^"\\]|\\.)*"/g;

const ALLOWED =
  'The reviewer only reads. Its shell runs git diff, log, show, status, grep, blame, branch (to list), ' +
  'merge-base, rev-parse, rev-list, ls-files, ls-tree, cat-file, shortlog and describe; grep on named files; ' +
  'find without -exec or -delete; and ls, cat, head, tail, wc, sort, uniq, cut, tr, nl, diff, cmp, stat, ' +
  'cd, pwd and echo, joined by pipes, && or ;. Use the Read, Grep and Glob tools for anything else ' +
  '(.claude/hooks/reviewer-read-only.mjs).';

class Blocked extends Error {}

/** Reads the quoted string that starts at `start`, returning its text and where it ends. */
function readQuoted(line, start) {
  const quote = line[start];
  let text = '';
  let i = start + 1;
  while (i < line.length && line[i] !== quote) {
    if (quote === '"' && (line[i] === '`' || line.startsWith('$(', i))) {
      throw new Blocked('it runs a command inside the line');
    }
    if (quote === '"' && line[i] === '\\') i++;
    text += line[i] ?? '';
    i++;
  }
  if (i >= line.length) throw new Blocked('a quote is never closed');
  return { text, end: i + 1 };
}

/** Reads the redirect at `start`, allowing only 2>&1, >/dev/null and the like. Returns where it ends. */
function readRedirect(line, start) {
  const [whole, operator, target] = /^(>&|&>>?|>>?)\|?\s*([^\s|&;<>]*)/.exec(line.slice(start));
  const toStream = operator === '>&' && /^(?:\d-?|-)$/.test(target);
  if (!toStream && target !== '/dev/null') throw new Blocked('it redirects output into a file');
  return start + whole.length;
}

/** What the piece of the line at `i` is. Throws if it's something only a shell can run. */
function pieceKind(line, i) {
  const c = line[i];
  if ('`()'.includes(c) || line.startsWith('$(', i)) throw new Blocked('it runs a command inside the line');
  if (c === '<') throw new Blocked('it reads from a redirect; name the file instead');
  if (c === '>' || line.startsWith('&>', i)) return 'redirect';
  if (c === "'" || c === '"') return 'quote';
  if ('|&;\n'.includes(c)) return 'separator';
  if (/\s/.test(c)) return 'space';
  return c === '\\' ? 'escape' : 'plain';
}

/** Splits a command line into commands, each a list of words. */
function parse(line) {
  const commands = [[]];
  let word = null;
  const add = (text) => (word = (word ?? '') + text);
  const endWord = () => {
    if (word !== null) commands.at(-1).push(word);
    word = null;
  };
  let i = 0;
  while (i < line.length) {
    const kind = pieceKind(line, i);
    if (kind === 'quote') {
      const quoted = readQuoted(line, i);
      add(quoted.text);
      i = quoted.end;
    } else if (kind === 'redirect') {
      if (!/^\d+$/.test(word)) endWord(); // 2>/dev/null: the 2 is the stream, not a word
      word = null;
      i = readRedirect(line, i);
    } else if (kind === 'separator' || kind === 'space') {
      endWord();
      if (kind === 'separator') commands.push([]);
      i++;
    } else {
      if (kind === 'escape') i++;
      add(line[i] ?? '');
      i++;
    }
  }
  endWord();
  return commands.filter((words) => words.length > 0);
}

function branchRisk(options) {
  const flags = options.filter((word) => word.startsWith('-'));
  const hasNames = options.some((word) => !word.startsWith('-'));
  if (!flags.every((flag) => BRANCH_LISTING.test(flag) || BRANCH_FILTERS.test(flag))) {
    return 'git branch may only list branches';
  }
  if (hasNames && !flags.some((flag) => BRANCH_FILTERS.test(flag))) return 'git branch <name> creates a branch';
  return null;
}

/** Why these git words could change something or read .env, or null if they only read. */
function gitRisk(args) {
  let rest = args;
  while (['--no-pager', '-P', '-C'].includes(rest[0])) rest = rest.slice(rest[0] === '-C' ? 2 : 1);
  const [subcommand = '', ...options] = rest;
  if (!GIT_READERS.has(subcommand)) return `git ${subcommand} isn't one of git's reading subcommands`;
  if (options.some((word) => GIT_RISKS.test(word))) return '--output writes a file, and --no-index reads ignored ones';
  if (subcommand === 'grep' && options.some((word) => GIT_GREP_RISKS.test(word))) return 'git grep -O runs a program';
  return subcommand === 'branch' ? branchRisk(options) : null;
}

/** Why this command could change something or read .env, or null if it only reads. */
function commandRisk([program, ...args]) {
  if (!READERS.has(program)) return `${program} isn't on the reviewer's list`;
  if (program === 'git') return gitRisk(args);
  if (args.some((word) => NAMES_ENV.test(word))) return ".env holds this project's secrets";
  if (program.endsWith('grep') && args.some((word) => GREP_RECURSIVE.test(word))) {
    return 'grep searches a folder; use git grep or the Grep tool, which skip node_modules, .venv and the git-ignored .env';
  }
  if (program === 'find' && args.some((word) => FIND_ACTIONS.test(word))) return 'find with -exec or -delete';
  if (program === 'sort' && args.some((word) => SORT_WRITES.test(word))) return 'sort -o writes a file';
  if (program === 'uniq' && args.filter((word) => !word.startsWith('-')).length > 1) return 'uniq writes its 2nd file';
  return null;
}

/** Why to block this command line, or null to let it run. */
function lineRisk(line) {
  if (DOT_PATTERN.test(line.replace(QUOTED, '""'))) return 'a pattern such as .e* could match .env';
  try {
    for (const words of parse(line)) {
      const risk = commandRisk(words);
      if (risk) return risk;
    }
    return null;
  } catch (error) {
    if (error instanceof Blocked) return error.message;
    throw error;
  }
}

let input;
try {
  input = JSON.parse(readFileSync(0, 'utf8'));
} catch {
  console.error("reviewer-read-only.mjs couldn't read the command, so it was blocked to be safe.");
  process.exit(2);
}

const risk = lineRisk(String(input.tool_input?.command ?? ''));
if (risk) {
  const reason = `Blocked: ${risk}. ${ALLOWED}`;
  console.log(
    JSON.stringify({
      hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'deny', permissionDecisionReason: reason },
    }),
  );
}
