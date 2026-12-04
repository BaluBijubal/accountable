// Tests for how `npm run dev`, `npm start`, `npm test` and the checks tell whether the packages need
// installing (scripts/installed.mjs). Run by `node --test`.

import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, test } from 'node:test';
import { markInstalled, needsInstall } from './installed.mjs';

let root;
beforeEach(() => {
  root = mkdtempSync(path.join(tmpdir(), 'installed-test-'));
  writeFileSync(path.join(root, 'package-lock.json'), '{"packages": {"node_modules/react": {}}}');
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

/** node_modules as an install by `main` left it: npm's own record, but none of ours. */
function installedByAnOlderCopy() {
  mkdirSync(path.join(root, 'node_modules'));
  writeFileSync(path.join(root, 'node_modules', '.package-lock.json'), '{}');
}

test('installs when nothing is installed', () => {
  assert.equal(needsInstall(root), true);
});

test('installs over packages it has no record of installing, as after an upgrade', () => {
  installedByAnOlderCopy();
  assert.equal(needsInstall(root), true);
});

test("doesn't install again while the lockfile is the one it installed", () => {
  installedByAnOlderCopy();
  markInstalled(root);
  assert.equal(needsInstall(root), false);
});

test('installs again once the lockfile changes, as when a pull adds a package', () => {
  installedByAnOlderCopy();
  markInstalled(root);
  writeFileSync(
    path.join(root, 'package-lock.json'),
    '{"packages": {"node_modules/react": {}, "node_modules/@supabase/supabase-js": {}}}',
  );
  assert.equal(needsInstall(root), true);
});

test("doesn't install again when only the lockfile's line endings change, as when git checks it out on Windows", () => {
  installedByAnOlderCopy();
  writeFileSync(path.join(root, 'package-lock.json'), '{\n  "packages": {}\n}\n');
  markInstalled(root);
  writeFileSync(path.join(root, 'package-lock.json'), '{\r\n  "packages": {}\r\n}\r\n');
  assert.equal(needsInstall(root), false);
});
