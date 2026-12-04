import { test as base, expect, type Page } from '@playwright/test';

type Watch = { problems: string[]; allowed: RegExp[] };

/** The stand-in people (the plan's table): Robin and Tess have display names, Sam has none. */
export const ROBIN = 'robin@example.com';
export const TESS = 'tess@example.com';
export const SAM = 'sam@example.com';

/** Where the stand-in keeps its session, as in frontend/src/auth/localSession.ts. */
export const LOCAL_SESSION_KEY = 'accountable-local-session';
export type Mode = 'light' | 'dark';

/**
 * Playwright's `test`, extended so that every test fails on a console error or warning, or on any
 * request that leaves the computer (QA1, RN6). A test that expects a particular message (such as
 * the 404 behind "This deal no longer exists") allows it with `allowConsole(/pattern/)`.
 *
 * Pages open in light mode: nothing is stored, so the theme is System, on Playwright's light device.
 * `test.use({ mode: 'dark' })` stores Dark before every page loads, as the menu would (SH7).
 *
 * Pages open signed in as the stand-in Robin Voss: the stand-in's session is stored before every
 * page loads, as signing in would (SI6). `test.use({ signedInAs: 'tess@example.com' })` signs in
 * as someone else, and `signedInAs: null` leaves the browser signed out.
 */
export const test = base.extend<{
  mode: Mode;
  openInMode: void;
  signedInAs: string | null;
  openSignedIn: void;
  consoleWatch: Watch;
  allowConsole: (pattern: RegExp) => void;
}>({
  mode: ['light', { option: true }],
  openInMode: [
    async ({ page, mode }, use) => {
      if (mode === 'dark') await page.addInitScript(() => localStorage.setItem('accountable-theme', 'dark'));
      await use();
    },
    { auto: true },
  ],
  signedInAs: [ROBIN, { option: true }],
  openSignedIn: [
    async ({ page, signedInAs }, use) => {
      if (signedInAs !== null) {
        await page.addInitScript(([key, email]) => localStorage.setItem(key, email), [
          LOCAL_SESSION_KEY,
          signedInAs,
        ] as const);
      }
      await use();
    },
    { auto: true },
  ],
  consoleWatch: [
    async ({ page }, use) => {
      const watch: Watch = { problems: [], allowed: [] };
      page.on('console', (message) => {
        if (message.type() === 'error' || message.type() === 'warning') {
          watch.problems.push(`console ${message.type()}: ${message.text()}`);
        }
      });
      page.on('pageerror', (error) => watch.problems.push(`page error: ${error.message}`));
      // Name the request behind a "Failed to load resource" message, so a failure says what failed.
      page.on('response', (response) => {
        if (response.status() >= 400) {
          watch.problems.push(
            `(${response.status()} for ${response.request().method()} ${new URL(response.url()).pathname})`,
          );
        }
      });
      await page.route('**/*', (route) => {
        const { hostname } = new URL(route.request().url());
        if (['localhost', '127.0.0.1', '[::1]', '::1'].includes(hostname)) return route.fallback();
        watch.problems.push(`request left the computer: ${route.request().url()}`);
        return route.abort();
      });
      await use(watch);
      // Checked here, after the test, rather than in afterEach, which runs before fixtures finish.
      const left = watch.problems.filter((p) => !watch.allowed.some((pattern) => pattern.test(p)));
      expect(left, 'console errors, warnings or outside requests').toEqual([]);
    },
    { auto: true },
  ],
  allowConsole: async ({ consoleWatch }, use) => {
    await use((pattern) => consoleWatch.allowed.push(pattern));
  },
});

/** Checks the page is in `mode`, so a run in dark mode can't quietly test light mode. */
export async function expectMode(page: Page, mode: Mode) {
  if (mode === 'dark') await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  else await expect(page.locator('html')).not.toHaveAttribute('data-theme');
}

export { expect };
