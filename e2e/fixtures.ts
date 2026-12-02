import { test as base, expect, type Page } from '@playwright/test';

type Watch = { problems: string[]; allowed: RegExp[] };
export type Mode = 'light' | 'dark';

/**
 * Playwright's `test`, extended so that every test fails on a console error or warning, or on any
 * request that leaves the computer (QA1, RN6). A test that expects a particular message (such as
 * the 404 behind "This deal no longer exists") allows it with `allowConsole(/pattern/)`.
 *
 * Pages open in light mode. `test.use({ mode: 'dark' })` stores dark mode before every page loads,
 * as the toggle would (SH7).
 */
export const test = base.extend<{
  mode: Mode;
  openInMode: void;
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
