/**
 * Criterion 6: the dashboard's figures match the data, and they reflect a deal marked won or a new
 * follow-up. A deal marked won gets today as its close date, counts toward this month, and makes
 * its main contact a customer.
 */
import type { Locator, Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { apiClient, rail, reseed, uniqueName } from './helpers';

test.beforeAll(() => {
  reseed();
});

const money = (n: number) => `$${n.toLocaleString('en-US')}`;
const plural = (n: number, one: string, many: string) => `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`;
const panel = (page: Page, label: string) =>
  page
    .getByRole('region', { name: 'Headline figures' })
    .locator('div')
    .filter({ has: page.getByRole('heading', { name: label, exact: true }) });

function todayISO() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

test('each figure on screen equals what the API returns', async ({ page }) => {
  const api = await apiClient();
  const d = await api.get('/dashboard');

  // The open pipeline equals the sum over every open deal, fetched page by page.
  let page_ = 1;
  let open = 0;
  let count = 0;
  for (;;) {
    const list = await api.get(`/deals?sort=close_date&page=${page_}`);
    for (const deal of list.items) {
      if (!['won', 'lost'].includes(deal.stage)) {
        open += deal.value;
        count += 1;
      }
    }
    if (page_ * list.page_size >= list.total) break;
    page_ += 1;
  }
  expect(d.open.value).toBe(open);
  expect(d.open.count).toBe(count);
  await api.dispose();

  await page.goto('/');
  await expect(panel(page, 'Open pipeline')).toContainText(money(d.open.value));
  await expect(panel(page, 'Open pipeline')).toContainText(plural(d.open.count, 'open deal', 'open deals'));
  for (const s of d.open.by_stage) await expect(panel(page, 'Open pipeline')).toContainText(money(s.value));
  await expect(panel(page, 'Expected revenue')).toContainText(money(d.open.expected));
  await expect(panel(page, 'Won this month')).toContainText(money(d.won_this_month.revenue));
  await expect(panel(page, 'Won this month')).toContainText(`Last month ${money(d.won_last_month.revenue)}`);
  await expect(panel(page, 'Won in the last 12 months')).toContainText(money(d.won_12_months.revenue));
  await expect(panel(page, 'Won in the last 12 months')).toContainText(plural(d.won_12_months.count, 'deal', 'deals'));

  const funnel = page.getByRole('img', { name: /^Sales funnel/ });
  for (const f of d.funnel) await expect(funnel).toContainText(money(f.value));
  const followUps = page.getByRole('region', { name: 'Follow-ups' });
  await expect(followUps.getByRole('checkbox')).toHaveCount(d.follow_ups.overdue.length + d.follow_ups.upcoming.length);
  await expect(followUps).toContainText(`${d.follow_ups.overdue.length} overdue`);
  await expect(followUps).toContainText(`${d.follow_ups.upcoming.length} in the next 7 days`);
  const recent = page.getByRole('region', { name: 'Recent activity' });
  for (const r of d.recent) await expect(recent).toContainText(r.description);
});

async function drag(page: Page, from: Locator, to: Locator) {
  const a = (await from.boundingBox())!;
  const b = (await to.boundingBox())!;
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await page.mouse.down();
  await page.mouse.move(a.x + a.width / 2 + 8, a.y + a.height / 2 + 6, { steps: 3 });
  await page.mouse.move(b.x + b.width / 2, b.y + b.height * 0.2, { steps: 20 });
  await page.waitForTimeout(150);
  await page.mouse.up();
}

test('dragging a deal to Won counts this month, sets today and makes its main contact a customer', async ({ page }) => {
  const api = await apiClient();
  const org = await api.post('/organizations', { name: uniqueName('Winning Org') });
  const contact = await api.post('/contacts', {
    name: uniqueName('Soon Customer'),
    organization_id: org.id,
    status: 'qualified',
  });
  const deal = await api.post('/deals', {
    name: uniqueName('Big win'),
    organization_id: org.id,
    contact_id: contact.id,
    value: 77_000,
    stage: 'negotiation',
  });
  const before = await api.get('/dashboard');

  await page.goto('/pipeline');
  const card = page.locator('[data-stage] [data-deal-id]').filter({ hasText: deal.name });
  await drag(page, card, page.locator('[data-stage=won] [data-deal-id]').first());
  await expect(page.getByText(`${contact.name} is now a customer.`)).toBeVisible();

  await rail(page).getByRole('link', { name: 'Dashboard' }).click();
  await expect(panel(page, 'Won this month')).toContainText(money(before.won_this_month.revenue + 77_000));
  await expect(panel(page, 'Won this month')).toContainText(plural(before.won_this_month.count + 1, 'deal', 'deals'));
  await expect(panel(page, 'Open pipeline')).toContainText(money(before.open.value - 77_000));

  const saved = await api.get(`/deals/${deal.id}`);
  expect(saved.close_date).toBe(todayISO());
  expect((await api.get(`/contacts/${contact.id}`)).status).toBe('customer');
  await api.dispose();

  await page.goto(`/contacts/${contact.id}`);
  await expect(page.getByRole('main').getByText('Customer').first()).toBeVisible();
});

test('a new follow-up shows on the dashboard without a reload', async ({ page }) => {
  const api = await apiClient();
  const org = await api.post('/organizations', { name: uniqueName('Follow Org') });
  const deal = await api.post('/deals', { name: uniqueName('Follow deal'), organization_id: org.id, value: 5_000 });
  await api.dispose();
  const due = new Date();
  due.setDate(due.getDate() + 2);
  const dueISO = `${due.getFullYear()}-${String(due.getMonth() + 1).padStart(2, '0')}-${String(due.getDate()).padStart(2, '0')}`;
  const text = uniqueName('Send the signed order form');

  await page.goto(`/deals/${deal.id}`);
  // A mark on the page: it's still there afterwards only if the page never reloaded.
  await page.evaluate(() => ((window as unknown as { __stayed: boolean }).__stayed = true));
  await page.getByRole('button', { name: 'Log activity' }).click();
  const form = page.getByRole('dialog', { name: 'Log activity' });
  await form.getByLabel(/^Description/).fill(text);
  await form.getByLabel('Follow-up date').fill(dueISO);
  await form.getByRole('button', { name: 'Log activity' }).click();
  await expect(form).toBeHidden();

  await rail(page).getByRole('link', { name: 'Dashboard' }).click();
  const followUps = page.getByRole('region', { name: 'Follow-ups' });
  await expect(followUps.getByRole('listitem').filter({ hasText: text })).toContainText('Due in 2 days');
  // Still the same page: no reload happened on the way.
  expect(await page.evaluate(() => (window as unknown as { __stayed?: boolean }).__stayed)).toBe(true);
});
