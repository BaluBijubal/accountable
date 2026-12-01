/**
 * Criterion 1: Accountable opens on the dashboard with sample data on every screen. Wrong
 * addresses and a stopped backend each say what's wrong, never a blank page.
 */
import { expect, test } from './fixtures';
import { apiClient, rail, reseed, rows } from './helpers';

test.beforeAll(() => {
  reseed();
});

test('opens on the Dashboard, with sample figures in every panel', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1, name: 'Dashboard' })).toBeVisible();
  await expect(rail(page).getByRole('link', { name: 'Dashboard' })).toHaveAttribute('aria-current', 'page');

  const figures = page.getByRole('region', { name: 'Headline figures' });
  for (const label of ['Open pipeline', 'Expected revenue', 'Won this month', 'Won in the last 12 months']) {
    await expect(figures.getByRole('heading', { name: label })).toBeVisible();
  }
  // Each headline figure is real money, not $0.
  const amounts = await figures.locator('span').filter({ hasText: /^\$\d/ }).allInnerTexts();
  expect(amounts.length).toBe(4);
  for (const amount of amounts) expect(amount).not.toBe('$0');

  await expect(page.getByRole('img', { name: /^Revenue won each month/ })).toBeVisible();
  await expect(page.getByRole('img', { name: /^Deals won each month/ })).toBeVisible();
  await expect(page.getByRole('img', { name: /^Sales funnel/ })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Follow-ups' }).getByRole('checkbox').first()).toBeVisible();
  await expect(page.getByRole('region', { name: 'Recent activity' }).getByRole('listitem')).toHaveCount(10);
});

test('every section shows sample records, and the rail marks the current one', async ({ page }) => {
  await page.goto('/');
  for (const [name, table] of [
    ['Organizations', 'Organizations'],
    ['Contacts', 'Contacts'],
    ['Deals', 'Deals'],
  ] as const) {
    await rail(page).getByRole('link', { name }).click();
    await expect(page.getByRole('heading', { level: 1 })).toContainText(name);
    await expect(rows(page, table)).toHaveCount(25);
    await expect(rail(page).getByRole('link', { name })).toHaveAttribute('aria-current', 'page');
  }
  await rail(page).getByRole('link', { name: 'Pipeline' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Pipeline' })).toBeVisible();
  await expect(page.locator('[data-stage=new] [data-deal-id]').first()).toBeVisible();
  await expect(rail(page).getByRole('link', { name: 'Pipeline' })).toHaveAttribute('aria-current', 'page');
  await rail(page).getByRole('link', { name: 'Dashboard' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Dashboard' })).toBeVisible();
});

test('an unknown address shows Page not found', async ({ page }) => {
  await page.goto('/no-such-page');
  await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible();
  await page.getByRole('link', { name: 'Go to the Dashboard', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Dashboard' })).toBeVisible();
});

test("a deleted deal's address says it no longer exists", async ({ page, allowConsole }) => {
  // The browser logs the 404 behind this page; that's the point of the test.
  allowConsole(/404/);
  const api = await apiClient();
  const deals = await api.get('/deals');
  const gone = deals.items[0];
  await api.delete(`/deals/${gone.id}`);
  await api.dispose();
  await page.goto(`/deals/${gone.id}`);
  await expect(page.getByRole('heading', { name: 'This deal no longer exists' })).toBeVisible();
  await page.getByRole('link', { name: 'Go to Deals' }).click();
  await expect(page).toHaveURL(/\/deals$/);
});

test('with the backend stopped, a notice says Accountable has stopped', async ({ page, allowConsole }) => {
  allowConsole(/Failed to load resource|ERR_FAILED|blocked/);
  // Only the API's own addresses: the app's source files live under /src/api/ too.
  const isApi = (url: URL) => url.pathname.startsWith('/api/');
  await page.route(isApi, (route) => route.abort('connectionrefused'));
  await page.goto('/');
  const notice = page.getByRole('alertdialog', { name: 'Accountable has stopped' });
  await expect(notice).toBeVisible();
  await expect(notice).toContainText('npm run dev');

  // Once the backend answers again, the notice goes by itself.
  await page.unroute(isApi);
  await expect(notice).toBeHidden({ timeout: 10_000 });
  await expect(page.getByRole('region', { name: 'Headline figures' })).toBeVisible();
});
