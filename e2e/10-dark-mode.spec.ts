/**
 * The theme (SH7), criterion 5: Light, Dark or System, chosen in the menu (SH10). A new browser
 * follows the device, and so does one holding a value other than light or dark. Dark switches every
 * section to dark mode at once, Light switches it back, and System switches as soon as the device
 * does. The choice survives a reload and signing out, with no flash of the other mode. Each test
 * starts in a new browser, with nothing stored, and a device in light mode.
 */
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { rail } from './helpers';

const DARK_PAGE = 'rgb(4, 35, 46)';
const LIGHT_PAGE = 'rgb(240, 244, 245)';

const pageColor = (page: Page) => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
const initials = (page: Page) => page.getByRole('banner').getByRole('button', { name: 'Robin Voss' });
const themeChoice = (page: Page, theme: string) => page.getByRole('menu').getByRole('menuitemradio', { name: theme });

/** Picks a theme in the menu, opening it first if it's closed. The menu stays open. */
async function choose(page: Page, theme: 'Light' | 'Dark' | 'System') {
  if (!(await page.getByRole('menu').isVisible())) await initials(page).click();
  await themeChoice(page, theme).click();
  await expect(themeChoice(page, theme)).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByRole('menu')).toBeVisible();
}

test('a new browser follows the device, light and dark, and so does one holding an unknown value', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto('/');
  await expect(initials(page)).toBeVisible();
  expect(await pageColor(page)).toBe(DARK_PAGE);
  await initials(page).click();
  await expect(themeChoice(page, 'System')).toHaveAttribute('aria-checked', 'true');

  await page.emulateMedia({ colorScheme: 'light' });
  await page.reload();
  await expect(initials(page)).toBeVisible();
  await expect(page.locator('html')).not.toHaveAttribute('data-theme');
  expect(await pageColor(page)).toBe(LIGHT_PAGE);

  await page.evaluate(() => localStorage.setItem('accountable-theme', 'midnight'));
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.reload();
  await expect(initials(page)).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  expect(await pageColor(page)).toBe(DARK_PAGE);
});

test("the menu's Dark switches every section to dark mode at once, and Light switches it back", async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('img', { name: /^Sales funnel/ })).toBeVisible();
  await choose(page, 'Dark');
  // Read straight away, not waited for: the switch has no fade.
  expect(await pageColor(page)).toBe(DARK_PAGE);
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await page.keyboard.press('Escape');

  for (const section of ['Organizations', 'Contacts', 'Deals', 'Pipeline', 'Dashboard']) {
    await rail(page).getByRole('link', { name: section }).click();
    await expect(page.getByRole('heading', { level: 1 })).toContainText(section);
    expect(await pageColor(page), section).toBe(DARK_PAGE);
  }

  await choose(page, 'Light');
  expect(await pageColor(page)).toBe(LIGHT_PAGE);
  await expect(page.locator('html')).not.toHaveAttribute('data-theme');
});

test('System follows the device as its setting changes', async ({ page }) => {
  await page.goto('/');
  await choose(page, 'Dark');
  await choose(page, 'System');
  expect(await pageColor(page)).toBe(LIGHT_PAGE);
  await page.emulateMedia({ colorScheme: 'dark' });
  await expect.poll(() => pageColor(page)).toBe(DARK_PAGE);
  await page.emulateMedia({ colorScheme: 'light' });
  await expect.poll(() => pageColor(page)).toBe(LIGHT_PAGE);

  // Dark stays dark whatever the device does.
  await choose(page, 'Dark');
  await page.emulateMedia({ colorScheme: 'light' });
  expect(await pageColor(page)).toBe(DARK_PAGE);
});

test('the choice survives a reload and signing out, with no flash of light mode', async ({ page, allowConsole }) => {
  await page.goto('/');
  await choose(page, 'Dark');
  await page.reload();
  await expect(initials(page)).toBeVisible();
  expect(await pageColor(page)).toBe(DARK_PAGE);

  await initials(page).click();
  await page.getByRole('menuitem', { name: 'Sign out' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Sign in' })).toBeVisible();
  expect(await pageColor(page)).toBe(DARK_PAGE);

  // With the app's own script held back, only index.html can set the theme, and the page is
  // already dark: its colors don't wait for the app, so the first frame isn't white. The same goes
  // for System on a dark device.
  allowConsole(/Failed to load resource/);
  await page.route(
    (url) => url.pathname === '/src/main.tsx',
    (route) => route.abort(),
  );
  await page.reload();
  await expect(page.locator('#root')).toBeEmpty();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  expect(await pageColor(page)).toBe(DARK_PAGE);

  await page.evaluate(() => localStorage.setItem('accountable-theme', 'system'));
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.reload();
  await expect(page.locator('#root')).toBeEmpty();
  expect(await pageColor(page)).toBe(DARK_PAGE);
});
