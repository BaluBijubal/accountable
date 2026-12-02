/**
 * Dark mode (SH7), the dark-mode change's criterion 2: the app opens in light mode, the toggle at
 * the foot of the rail switches every section to dark mode and back and names the mode it switches
 * to, and the browser remembers the choice. Each test starts in a new browser, with nothing stored.
 */
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { rail } from './helpers';

const DARK_PAGE = 'rgb(4, 35, 46)';
const LIGHT_PAGE = 'rgb(240, 244, 245)';

const toggle = (page: Page) => page.getByRole('complementary').getByRole('button', { name: /^(Dark|Light) mode$/ });
const pageColor = (page: Page) => page.evaluate(() => getComputedStyle(document.body).backgroundColor);

test('a new browser opens in light mode, with the toggle offering dark mode', async ({ page }) => {
  await page.goto('/');
  await expect(toggle(page)).toHaveAccessibleName('Dark mode');
  await expect(page.locator('html')).not.toHaveAttribute('data-theme');
  expect(await pageColor(page)).toBe(LIGHT_PAGE);
});

test('the toggle turns the page dark at once, and every section stays dark', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('img', { name: /^Sales funnel/ })).toBeVisible();
  await toggle(page).click();
  // Read straight away, not waited for: the switch has no fade.
  expect(await pageColor(page)).toBe(DARK_PAGE);
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(toggle(page)).toHaveAccessibleName('Light mode');

  for (const section of ['Organizations', 'Contacts', 'Deals', 'Pipeline', 'Dashboard']) {
    await rail(page).getByRole('link', { name: section }).click();
    await expect(page.getByRole('heading', { level: 1 })).toContainText(section);
    expect(await pageColor(page), section).toBe(DARK_PAGE);
    await expect(toggle(page)).toHaveAccessibleName('Light mode');
  }
});

test('a reload stays dark, and the page is dark before the app loads', async ({ page, allowConsole }) => {
  await page.goto('/');
  await toggle(page).click();
  await page.reload();
  await expect(toggle(page)).toHaveAccessibleName('Light mode');
  expect(await pageColor(page)).toBe(DARK_PAGE);

  // With the app's own script held back, only index.html can set the mode, and the page is
  // already dark: its colors don't wait for the app, so the first frame isn't white.
  allowConsole(/Failed to load resource/);
  await page.route(
    (url) => url.pathname === '/src/main.tsx',
    (route) => route.abort(),
  );
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(page.locator('#root')).toBeEmpty();
  expect(await pageColor(page)).toBe(DARK_PAGE);
});

test('pressing it again goes back to light mode, and a reload stays light', async ({ page }) => {
  await page.goto('/');
  await toggle(page).click();
  await toggle(page).click();
  expect(await pageColor(page)).toBe(LIGHT_PAGE);
  await expect(toggle(page)).toHaveAccessibleName('Dark mode');
  await page.reload();
  await expect(toggle(page)).toHaveAccessibleName('Dark mode');
  await expect(page.locator('html')).not.toHaveAttribute('data-theme');
  expect(await pageColor(page)).toBe(LIGHT_PAGE);
});

test('a stored value other than light or dark opens in light mode', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('accountable-theme', 'midnight'));
  await page.goto('/');
  await expect(toggle(page)).toHaveAccessibleName('Dark mode');
  await expect(page.locator('html')).not.toHaveAttribute('data-theme');
  expect(await pageColor(page)).toBe(LIGHT_PAGE);
});
