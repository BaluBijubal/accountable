#!/usr/bin/env node
// ui-check's PreToolUse hook (.claude/agents/ui-check.md), on the Playwright MCP server's tools: keeps
// every file they save for ui-check in .playwright-mcp/, which git ignores. Those tools save a
// screenshot, a snapshot or a result wherever their `filename` says, resolved against the project, so
// dashboard.png would land in the project root, where the next `git add .` would commit it, and a path
// into frontend/ could overwrite code.

import { readFileSync } from 'node:fs';
import path from 'node:path';

const FOLDER = '.playwright-mcp';

let input;
try {
  input = JSON.parse(readFileSync(0, 'utf8'));
} catch {
  console.error("ui-check-files.mjs couldn't read what the tool was about to do, so it was blocked to be safe.");
  process.exit(2);
}

const projectDir = process.env.CLAUDE_PROJECT_DIR || input.cwd || process.cwd();
const filename = input.tool_input?.filename;

if (typeof filename === 'string' && filename !== '') {
  const insideFolder = path.relative(path.resolve(projectDir, FOLDER), path.resolve(projectDir, filename));
  if (insideFolder === '' || insideFolder.startsWith('..') || path.isAbsolute(insideFolder)) {
    const reason =
      `Blocked: ui-check saves its files only in ${FOLDER}/, which git ignores, and "${filename}" is outside it. ` +
      `Name the file inside it, such as ${FOLDER}/dashboard-light.png (.claude/hooks/ui-check-files.mjs).`;
    console.log(
      JSON.stringify({
        hookSpecificOutput: {
          hookEventName: 'PreToolUse',
          permissionDecision: 'deny',
          permissionDecisionReason: reason,
        },
      }),
    );
  }
}
