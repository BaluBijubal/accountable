/**
 * Criterion 8: with a few thousand of each record, every screen shows its data within a second,
 * tables and the top bar's search answer in under half a second, and changes show before the server replies (PF1 to PF3).
 *
 * These run against the development server, as people do with `npm run dev`. Each screen is
 * opened once first, so Vite's first build of a page isn't what gets timed.
 */
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { delayApi, rail, reseed, rows, uniqueName } from './helpers';

test.describe.configure({ mode: 'serial' });

test.beforeAll(() => {
  reseed({ large: true });
});

test.afterAll(() => {
  reseed();
});

const SCREENS: [string, (page: Page) => ReturnType<Page['locator']>][] = [
  ['Organizations', (page) => rows(page, 'Organizations').first()],
  ['Contacts', (page) => rows(page, 'Contacts').first()],
  ['Deals', (page) => rows(page, 'Deals').first()],
  ['Pipeline', (page) => page.locator('[data-stage=negotiation] [data-deal-id]').first()],
  ['Dashboard', (page) => page.getByRole('region', { name: 'Recent activity' }).getByRole('listitem').first()],
];

async function warmUp(page: Page) {
  await page.goto('/');
  for (const [name, shown] of SCREENS) {
    await rail(page).getByRole('link', { name }).click();
    await expect(shown(page)).toBeVisible();
  }
}

async function timed(action: () => Promise<unknown>, done: () => Promise<unknown>): Promise<number> {
  const start = Date.now();
  await action();
  await done();
  return Date.now() - start;
}

/**
 * Where each screen's data shows, as the page itself can check it cheaply: a CSS selector, or the
 * panel under a heading. (Playwright's role lookups work out every element's accessible name, on
 * the page's own thread, so they'd slow down the very thing being timed.)
 */
const SHOWN: Record<string, { selector?: string; panel?: string }> = {
  Organizations: { selector: 'table[aria-label="Organizations"] tbody tr' },
  Contacts: { selector: 'table[aria-label="Contacts"] tbody tr' },
  Deals: { selector: 'table[aria-label="Deals"] tbody tr' },
  Pipeline: { selector: '[data-stage=negotiation] [data-deal-id]' },
  Dashboard: { panel: 'Recent activity' },
};

/**
 * Milliseconds from clicking a section in the rail to the first frame with its data on the page,
 * timed by the page's own clock. Playwright's assertions check again after 100, 250 and 500ms,
 * so timed with them, a screen ready at 400ms counts as about 850ms.
 */
async function timeToShow(page: Page, name: string): Promise<number> {
  await page.evaluate(() => {
    const w = window as unknown as { clickedAt?: number };
    delete w.clickedAt;
    document.addEventListener('click', () => (w.clickedAt = performance.now()), { capture: true, once: true });
  });
  await rail(page).getByRole('link', { name }).click();
  const shown = await page.waitForFunction(
    ({ selector, panel }) => {
      const clickedAt = (window as unknown as { clickedAt?: number }).clickedAt;
      if (clickedAt === undefined) return false;
      const found = selector
        ? document.querySelector(selector)
        : [...document.querySelectorAll('main h2')]
            .find((h) => h.textContent === panel)
            ?.closest('section')
            ?.querySelector('li');
      return found ? Math.max(1, performance.now() - clickedAt) : false;
    },
    SHOWN[name],
    { polling: 'raf', timeout: 10_000 },
  );
  return Math.round((await shown.jsonValue()) as number);
}

test('each screen shows its data within a second of clicking the rail', async ({ page }) => {
  await warmUp(page);
  for (const [name, shown] of SCREENS) {
    // Leave for another screen first, so the data isn't simply still on screen.
    const other = name === 'Dashboard' ? 'Deals' : 'Dashboard';
    await rail(page).getByRole('link', { name: other }).click();
    await expect(page.getByRole('heading', { level: 1 })).toContainText(other);
    await page.evaluate(() => (document.querySelector('main') as HTMLElement).scrollTo(0, 0));
    const ms = await timeToShow(page, name);
    await expect(shown(page)).toBeVisible();
    console.log(`${name}: ${ms}ms`);
    expect(ms, `${name} took ${ms}ms`).toBeLessThan(1000);
  }
});

test('search, sort and paging take under half a second', async ({ page }) => {
  await page.goto('/deals');
  await expect(rows(page, 'Deals').first()).toBeVisible();
  const first = () => rows(page, 'Deals').first().locator('td:first-child').innerText();

  // Search: from the last key to the results, including the 200ms wait after typing.
  const before = await first();
  const search = await timed(
    () => page.getByRole('searchbox', { name: 'Search deals' }).fill('rollout'),
    () => expect.poll(first, { intervals: [20] }).toMatch(/rollout/i),
  );
  // Sort
  const shown = await first();
  const sort = await timed(
    () => page.getByRole('table', { name: 'Deals' }).getByRole('button', { name: 'Value', exact: true }).click(),
    () => expect.poll(first, { intervals: [20] }).not.toBe(shown),
  );
  // Page
  const pager = page.getByRole('navigation', { name: 'Pages' });
  // Checked every 20ms, like the search and sort, rather than on Playwright's widening schedule.
  const paging = await timed(
    () => pager.getByRole('button', { name: 'Next' }).click(),
    () => expect.poll(() => pager.innerText(), { intervals: [20], timeout: 2000 }).toContain('26–50 of'),
  );
  const lastPage = pager.getByRole('button', { name: /^Page \d+$/ }).last();
  const jump = await timed(
    () => lastPage.click(),
    () => expect.poll(() => lastPage.getAttribute('aria-current'), { intervals: [20], timeout: 2000 }).toBe('page'),
  );
  console.log({ search, sort, paging, jump });
  expect(before).not.toBe('');
  for (const [what, ms] of Object.entries({ search, sort, paging, jump }))
    expect(ms, `${what} took ${ms}ms`).toBeLessThan(500);
});

test("the top bar's search answers in under half a second", async ({ page }) => {
  await page.goto('/deals');
  await expect(rows(page, 'Deals').first()).toBeVisible();
  const box = page.getByRole('combobox', { name: 'Search' });
  // Asked once first, so Vite's first build of the results isn't what gets timed. Emptying the box
  // closes them, so the next ones show only once their own answer is in.
  await box.fill('rollout');
  await expect(page.getByRole('listbox', { name: 'Search results' })).toBeVisible();
  await box.fill('');
  await expect(page.getByRole('listbox', { name: 'Search results' })).toBeHidden();

  // From the last key to the results, including the 200ms wait after typing.
  const shown = () =>
    page
      .locator('[cmdk-item]')
      .filter({ hasText: /renewal/i })
      .count();
  const ms = await timed(
    () => box.fill('renewal'),
    () => expect.poll(shown, { intervals: [20] }).toBeGreaterThan(0),
  );
  console.log({ topSearch: ms });
  expect(ms, `the top bar's search took ${ms}ms`).toBeLessThan(500);
});

test('with the server slowed by 2 seconds, a drag, an edit and an add show at once', async ({ page }) => {
  await page.goto('/pipeline');
  const card = page.locator('[data-stage=proposal] [data-deal-id]').first();
  await expect(card).toBeVisible();
  const name = (await card.locator(':scope > div:first-child').innerText()).trim();
  await delayApi(page, 2000);

  // A drag
  const target = page.locator('[data-stage=negotiation] [data-deal-id]').first();
  const a = (await card.boundingBox())!;
  const b = (await target.boundingBox())!;
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await page.mouse.down();
  await page.mouse.move(a.x + a.width / 2 + 8, a.y + a.height / 2 + 6, { steps: 3 });
  await page.mouse.move(b.x + b.width / 2, b.y + b.height * 0.2, { steps: 15 });
  await page.waitForTimeout(100);
  const dropped = Date.now();
  await page.mouse.up();
  await expect(page.locator('[data-stage=negotiation] [data-deal-id]').filter({ hasText: name })).toHaveCount(1, {
    timeout: 1000,
  });
  expect(Date.now() - dropped).toBeLessThan(1000);

  // An edit
  await page.goto('/deals');
  await expect(rows(page, 'Deals').first()).toBeVisible();
  await rows(page, 'Deals').first().getByRole('button', { name: 'Edit' }).click();
  const form = page.getByRole('dialog', { name: 'Edit deal' });
  await form.getByLabel(/^Value/).fill('123,456');
  const saved = Date.now();
  await form.getByRole('button', { name: 'Save' }).click();
  await expect(rows(page, 'Deals').first()).toContainText('$123,456', { timeout: 1000 });
  expect(Date.now() - saved).toBeLessThan(1000);

  // An add
  await page.goto('/organizations');
  await expect(rows(page, 'Organizations').first()).toBeVisible();
  const org = uniqueName('Instant Org');
  await page.getByRole('button', { name: 'Add organization' }).click();
  await page.getByRole('dialog', { name: 'Add organization' }).getByLabel(/^Name/).fill(org);
  const added = Date.now();
  await page.getByRole('dialog', { name: 'Add organization' }).getByRole('button', { name: 'Save' }).click();
  await expect(rows(page, 'Organizations').first()).toContainText(org, { timeout: 1000 });
  expect(Date.now() - added).toBeLessThan(1000);
  await page.waitForTimeout(2500); // let the slowed saves finish before the test ends
});

test('no task takes over 200ms while dragging with 1,000 cards on the board', async ({ page }) => {
  await page.goto('/pipeline');
  const cards = page.locator('[data-stage=proposal] [data-deal-id]');
  await expect(cards.first()).toBeVisible();
  await expect(page.locator('dl').filter({ hasText: 'Open deals' }).locator('dd').first()).toHaveText(
    /^1,0\d\d$|^9\d\d$/,
  );

  async function dragAcross(drop: boolean) {
    const card = cards.nth(2);
    const a = (await card.boundingBox())!;
    const col = (await page.locator('[data-stage=negotiation]').boundingBox())!;
    const x0 = a.x + a.width / 2;
    const y0 = a.y + a.height / 2;
    const x1 = col.x + col.width / 2;
    await page.mouse.move(x0, y0);
    await page.mouse.down();
    await page.mouse.move(x0 + 8, y0 + 4, { steps: 2 });
    for (let i = 1; i <= 30; i++) await page.mouse.move(x0 + ((x1 - x0) * i) / 30, y0 + 100 * Math.sin(i / 5));
    for (let i = 1; i <= 30; i++) await page.mouse.move(x1, y0 + 240 * Math.sin(i / 7));
    if (drop) await page.mouse.up();
    else {
      await page.keyboard.press('Escape');
      await page.mouse.up();
    }
  }

  // Once to warm up, put back with Escape; then measured.
  await dragAcross(false);
  await page.evaluate(() => {
    (window as unknown as { tasks: number[] }).tasks = [];
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries())
        (window as unknown as { tasks: number[] }).tasks.push(Math.round(entry.duration));
    }).observe({ type: 'longtask' });
  });
  await dragAcross(true);
  await page.waitForTimeout(1500);
  const tasks = await page.evaluate(() => (window as unknown as { tasks: number[] }).tasks);
  console.log('long tasks during the drag (ms):', tasks);
  expect(Math.max(0, ...tasks)).toBeLessThan(200);
});
