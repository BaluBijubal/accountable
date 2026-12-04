import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { request as playwrightRequest, type APIRequestContext, type Page } from '@playwright/test';

const IS_WINDOWS = process.platform === 'win32';
export const API = 'http://127.0.0.1:8001/api';

function testDb(): string {
  const db = process.env.ACCOUNTABLE_E2E_DB;
  if (!db) throw new Error('ACCOUNTABLE_E2E_DB is set by playwright.config.ts');
  return db;
}

/** The test backend's settings: local mode, on the test database. */
const localMode = () => ({ ...process.env, ACCOUNTABLE_DB: testDb(), ACCOUNTABLE_MODE: 'local' });

/** Reset the test database to the sample data with the seed command, as a person would (RN4). */
export function reseed({ large = false }: { large?: boolean } = {}): string {
  const args = ['run', 'python', '-m', 'accountable.seed', '--yes', ...(large ? ['--large'] : [])];
  const result = spawnSync(IS_WINDOWS ? ['uv', ...args].join(' ') : 'uv', IS_WINDOWS ? [] : args, {
    env: localMode(),
    shell: IS_WINDOWS,
    encoding: 'utf8',
    timeout: 120_000,
  });
  if (result.status !== 0) throw new Error(`The seed command failed:\n${result.stdout}\n${result.stderr}`);
  return result.stdout;
}

let counter = 0;
/** A name no sample record has, so a test can find what it made. */
export function uniqueName(prefix: string): string {
  counter += 1;
  return `${prefix} ${Date.now().toString(36).slice(-5)}${counter}`;
}

/**
 * Calls to the test backend, for setting things up and checking them, signed in as the stand-in
 * `as`: Robin Voss unless told otherwise.
 */
export async function apiClient(base = API, as = 'robin@example.com') {
  const ctx: APIRequestContext = await playwrightRequest.newContext({
    extraHTTPHeaders: { Authorization: `Bearer local:${as}` },
  });
  const call = async <T>(method: string, path: string, data?: unknown): Promise<T> => {
    const reply = await ctx.fetch(`${base}${path}`, { method, data });
    if (!reply.ok()) throw new Error(`${method} ${path}: ${reply.status()} ${await reply.text()}`);
    return (reply.status() === 204 ? undefined : await reply.json()) as T;
  };
  return {
    get: <T = unknown>(path: string) => call<T>('GET', path),
    post: <T = unknown>(path: string, data: unknown = {}) => call<T>('POST', path, data),
    patch: <T = unknown>(path: string, data: unknown) => call<T>('PATCH', path, data),
    delete: (path: string) => call<void>('DELETE', path),
    dispose: () => ctx.dispose(),
  };
}

/** Hold every change on its way to the server for `ms`, to check the screen changes before the reply (PF2). */
export async function delayApi(page: Page, ms: number, methods = ['POST', 'PATCH', 'DELETE']) {
  // Only the API's own addresses: the app's source files live under /src/api/ too.
  await page.route(
    (url) => url.pathname.startsWith('/api/'),
    async (route) => {
      if (methods.includes(route.request().method())) await new Promise((r) => setTimeout(r, ms));
      await route.fallback();
    },
  );
}

/**
 * Another backend on port 8002 on the same database file. A new process sees every saved
 * change, which proves the same thing as a restart.
 */
export async function secondBackend(): Promise<{ url: string; stop: () => void }> {
  const args = ['run', 'uvicorn', 'accountable.app:app', '--host', '127.0.0.1', '--port', '8002'];
  const child: ChildProcess = spawn(IS_WINDOWS ? ['uv', ...args].join(' ') : 'uv', IS_WINDOWS ? [] : args, {
    env: localMode(),
    shell: IS_WINDOWS,
    stdio: 'ignore',
    detached: !IS_WINDOWS,
  });
  const stop = () => {
    if (!child.pid) return;
    if (IS_WINDOWS) spawnSync('taskkill', ['/pid', String(child.pid), '/T', '/F'], { stdio: 'ignore' });
    else process.kill(-child.pid, 'SIGTERM');
  };
  const url = 'http://127.0.0.1:8002/api';
  for (let i = 0; i < 120; i++) {
    try {
      const reply = await fetch(`${url}/health`);
      if (reply.ok) return { url, stop };
    } catch {
      /* not up yet */
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  stop();
  throw new Error('The second backend did not start');
}

/** The rail's link to a section. */
export function rail(page: Page) {
  return page.getByRole('navigation', { name: 'Sections' });
}

/** The table's body rows. */
export function rows(page: Page, table: string) {
  return page.getByRole('table', { name: table }).locator('tbody tr');
}

/** The names in the first column of a table, as shown. */
export async function firstColumn(page: Page, table: string): Promise<string[]> {
  return (await rows(page, table).locator('td:first-child').allInnerTexts()).map((t) => t.trim());
}
