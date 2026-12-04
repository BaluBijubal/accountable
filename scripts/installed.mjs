// Whether the packages installed in node_modules are the ones package-lock.json names.
//
// npm writes node_modules/.package-lock.json at the end of any install, but that file alone can't
// say which lockfile it installed: after a pull or a change of branch that adds a package, an older
// install would still pass. So each install `dev.mjs` makes records the lockfile's hash beside the
// packages, and a lockfile with another hash, or no record, means installing again.
//
// It uses only Node's own modules, since it runs before anything is installed.

import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const RECORD = path.join('node_modules', '.accountable-installed');

// Line endings don't count: npm writes the lockfile with LF, and git on Windows may check it out
// with CRLF, which names the same packages.
function lockfileHash(root) {
  const lockfile = readFileSync(path.join(root, 'package-lock.json'), 'utf8').replace(/\r\n/g, '\n');
  return createHash('sha256').update(lockfile).digest('hex');
}

/** True when nothing is installed yet, or what is installed was installed from another lockfile. */
export function needsInstall(root) {
  const record = path.join(root, RECORD);
  return !existsSync(record) || readFileSync(record, 'utf8').trim() !== lockfileHash(root);
}

/** Records that the packages now match the lockfile. Call it after `npm install` succeeds. */
export function markInstalled(root) {
  writeFileSync(path.join(root, RECORD), `${lockfileHash(root)}\n`);
}
