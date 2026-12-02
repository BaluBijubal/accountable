#!/usr/bin/env node
// Scans the repo for secrets with gitleaks: every commit in the history, then the files on disk,
// or with `--staged` only the changes staged for the next commit. The rules and what they allow,
// such as the git-ignored .env, are in .gitleaks.toml.
//
// gitleaks is a single program, not an npm or Python package, so the first run downloads the
// pinned release below from GitHub, checks it against its SHA-256 and keeps it in node_modules.

import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const VERSION = '8.30.1';
// From https://github.com/gitleaks/gitleaks/releases/download/v8.30.1/gitleaks_8.30.1_checksums.txt
const RELEASES = {
  'darwin-arm64': ['darwin_arm64.tar.gz', 'b40ab0ae55c505963e365f271a8d3846efbc170aa17f2607f13df610a9aeb6a5'],
  'darwin-x64': ['darwin_x64.tar.gz', 'dfe101a4db2255fc85120ac7f3d25e4342c3c20cf749f2c20a18081af1952709'],
  'linux-arm64': ['linux_arm64.tar.gz', 'e4a487ee7ccd7d3a7f7ec08657610aa3606637dab924210b3aee62570fb4b080'],
  'linux-x64': ['linux_x64.tar.gz', '551f6fc83ea457d62a0d98237cbad105af8d557003051f41f3e7ca7b3f2470eb'],
  'win32-arm64': ['windows_arm64.zip', 'b95f5e4f5c425cedca7ee203d9afd29597e692c4924a12ed42f970537c72cc0f'],
  'win32-x64': ['windows_x64.zip', 'd29144deff3a68aa93ced33dddf84b7fdc26070add4aa0f4513094c8332afc4e'],
};
const IS_WINDOWS = process.platform === 'win32';
const INSTALL_DIR = path.join(ROOT, 'node_modules', '.cache', 'gitleaks', VERSION);
const PROGRAM = path.join(INSTALL_DIR, IS_WINDOWS ? 'gitleaks.exe' : 'gitleaks');

function stop(message) {
  console.error(`\n${message}\n`);
  process.exit(1);
}

async function download(url) {
  const reply = await fetch(url).catch((error) => stop(`Couldn't download gitleaks from ${url}: ${error.message}`));
  if (!reply.ok) stop(`Couldn't download gitleaks from ${url}: HTTP ${reply.status}`);
  return Buffer.from(await reply.arrayBuffer());
}

// Windows' own tar (bsdtar) reads zip files; the GNU tar that comes with Git for Windows doesn't.
const tarProgram = () =>
  IS_WINDOWS ? path.join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'tar.exe') : 'tar';

async function install() {
  const release = RELEASES[`${process.platform}-${process.arch}`];
  if (!release) stop(`There's no gitleaks ${VERSION} download for ${process.platform} ${process.arch}.`);
  const [suffix, sha256] = release;
  const file = `gitleaks_${VERSION}_${suffix}`;
  console.log(`Downloading gitleaks ${VERSION}, once.`);
  const archive = await download(`https://github.com/gitleaks/gitleaks/releases/download/v${VERSION}/${file}`);
  const actual = createHash('sha256').update(archive).digest('hex');
  if (actual !== sha256) stop(`The gitleaks download doesn't match its checksum, so it wasn't used.`);
  mkdirSync(INSTALL_DIR, { recursive: true });
  const archivePath = path.join(INSTALL_DIR, file);
  writeFileSync(archivePath, archive);
  const unpacked = spawnSync(tarProgram(), ['-xf', archivePath, '-C', INSTALL_DIR], { stdio: 'inherit' });
  rmSync(archivePath);
  if (unpacked.status !== 0 || !existsSync(PROGRAM)) stop(`Couldn't unpack ${file}.`);
}

const SCANS = {
  git: { what: 'every commit', args: ['git'] },
  dir: { what: 'the files on disk', args: ['dir'] },
  staged: { what: 'the staged changes', args: ['git', '--pre-commit', '--staged'] },
};

function scan(name) {
  const { what, args } = SCANS[name];
  console.log(`gitleaks: ${what}`);
  const options = ['--config', '.gitleaks.toml', '--redact', '--no-banner', '--verbose', '.'];
  return spawnSync(PROGRAM, [...args, ...options], { cwd: ROOT, stdio: 'inherit' }).status === 0;
}

// `--staged` scans only what's about to be committed, for the pre-commit hook in lefthook.yml.
if (!existsSync(PROGRAM)) await install();
const results = (process.argv.includes('--staged') ? ['staged'] : ['git', 'dir']).map(scan);
if (results.includes(false)) process.exit(1);
