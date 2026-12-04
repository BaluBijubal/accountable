/**
 * Criterion 4: dragging a deal to another column changes its stage and probability; a card dropped
 * anywhere stays there; the figures change as soon as a card moves; a deal added in a column starts
 * at that stage; late deals stand out; Won and Lost show only the last 30 days.
 */
import type { Locator, Page } from '@playwright/test';
import type { Contact, Deal, Organization, Pipeline } from '../frontend/src/api/types';
import { expect, test } from './fixtures';
import { apiClient, delayApi, reseed, rows, uniqueName } from './helpers';

test.beforeAll(() => {
  reseed();
});

const column = (page: Page, name: string) => page.getByRole('region', { name, exact: true });
const cardsIn = (page: Page, name: string) => column(page, name).locator('[data-deal-id]');
const card = (page: Page, name: string) => page.locator('[data-stage] [data-deal-id]').filter({ hasText: name });
const figure = (page: Page, label: string) =>
  page.locator('dl').filter({ hasText: 'Open deals' }).locator('div').filter({ hasText: label }).locator('dd');

async function namesIn(page: Page, stage: string): Promise<string[]> {
  return (await cardsIn(page, stage).locator(':scope > div:first-child').allInnerTexts()).map((t) => t.trim());
}

/** Drag a card with the mouse and drop it over the top or bottom half of another card, or into a column. */
async function drag(page: Page, from: Locator, to: Locator, half: 'top' | 'bottom' = 'bottom') {
  const a = (await from.boundingBox())!;
  const b = (await to.boundingBox())!;
  const x = a.x + a.width / 2;
  const y = a.y + a.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 8, y + 6, { steps: 3 });
  const ty = half === 'bottom' ? b.y + b.height * 0.8 : b.y + b.height * 0.2;
  await page.mouse.move(b.x + b.width / 2, ty, { steps: 20 });
  await page.waitForTimeout(150);
  await page.mouse.move(b.x + b.width / 2, ty + (half === 'bottom' ? 3 : -3), { steps: 3 });
  await page.waitForTimeout(100);
  await page.mouse.up();
}

/**
 * Drag, then let the move save and the cards finish sliding into place (180ms) before the next
 * drag, so each check sees the saved order. (A drag straight after a drop works too: see
 * "a card can be picked up straight after the last drop".)
 */
async function dragAndSettle(page: Page, from: Locator, to: Locator, half: 'top' | 'bottom') {
  const saved = page.waitForResponse((r) => r.url().includes('/move'));
  await drag(page, from, to, half);
  await saved;
  await page.waitForTimeout(400);
}

/** A deal of our own at the top of a column, with a main contact. */
async function newDeal(stage: string, extra: Record<string, unknown> = {}) {
  const api = await apiClient();
  const org = await api.post<Organization>('/organizations', { name: uniqueName('Board Org') });
  const contact = await api.post<Contact>('/contacts', { name: uniqueName('Board Person'), organization_id: org.id });
  const deal = await api.post<Deal>('/deals', {
    name: uniqueName('Board deal'),
    organization_id: org.id,
    contact_id: contact.id,
    value: 40_000,
    stage,
    close_date: '2027-02-01',
    ...extra,
  });
  await api.dispose();
  return { deal, contact, org };
}

test('dragging a card to another column changes its stage and probability', async ({ page }) => {
  const { deal } = await newDeal('proposal');
  await page.goto('/pipeline');
  const target = cardsIn(page, 'Negotiation').first();
  await drag(page, card(page, deal.name), target, 'top');
  await expect(page.getByText('Moved to Negotiation. Probability set to 75%.')).toBeVisible();
  await expect(cardsIn(page, 'Negotiation').first()).toContainText(deal.name);
  await expect(cardsIn(page, 'Negotiation').first()).toContainText('75%');

  await page.goto(`/deals?q=${encodeURIComponent(deal.name)}`);
  await expect(rows(page, 'Deals').first()).toContainText('Negotiation');
  await expect(rows(page, 'Deals').first()).toContainText('75%');
});

test('a card over another column leaves a faded copy in its old place, and Escape puts it back', async ({ page }) => {
  const { deal } = await newDeal('new');
  await page.goto('/pipeline');
  const mine = card(page, deal.name);
  const was = (await mine.boundingBox())!;
  await mine.focus();
  await page.keyboard.press('Space');
  await page.waitForTimeout(150);
  await page.keyboard.press('ArrowRight');
  await page.waitForTimeout(250);

  // The card is over Qualified; New keeps a faded copy where it was, which isn't a card you can use.
  await expect(column(page, 'Qualified').locator('[data-deal-id]').filter({ hasText: deal.name })).toHaveCount(1);
  await expect(cardsIn(page, 'New').filter({ hasText: deal.name })).toHaveCount(0);
  const copy = column(page, 'New').locator('[aria-hidden=true]').filter({ hasText: deal.name });
  await expect(copy).toHaveCSS('opacity', '0.35');
  const at = (await copy.boundingBox())!;
  expect(Math.abs(at.y - was.y)).toBeLessThan(2);
  expect(Math.abs(at.x - was.x)).toBeLessThan(2);

  await page.keyboard.press('Escape');
  await expect(copy).toHaveCount(0);
  await expect(cardsIn(page, 'New').filter({ hasText: deal.name })).toHaveCount(1);
  const api = await apiClient();
  expect((await api.get<Deal>(`/deals/${deal.id}`)).stage).toBe('new');
  await api.dispose();
});

test('cards dropped at the top, in the middle and at the bottom of their column stay there', async ({ page }) => {
  await page.goto('/pipeline');
  await expect(cardsIn(page, 'Lost').first()).toBeVisible();
  const lost = await namesIn(page, 'Lost');
  expect(lost.length).toBeGreaterThanOrEqual(3);
  const [a, b, c] = lost;

  // The top card to the bottom
  await dragAndSettle(page, card(page, a), card(page, c), 'bottom');
  await expect.poll(() => namesIn(page, 'Lost')).toEqual([b, c, a]);
  // The bottom card to the middle
  await dragAndSettle(page, card(page, a), card(page, c), 'top');
  await expect.poll(() => namesIn(page, 'Lost')).toEqual([b, a, c]);
  // The last card to the top
  await dragAndSettle(page, card(page, c), card(page, b), 'top');
  await expect.poll(() => namesIn(page, 'Lost')).toEqual([c, b, a]);

  await page.waitForLoadState('networkidle');
  await page.reload();
  await expect.poll(() => namesIn(page, 'Lost')).toEqual([c, b, a]);
});

test('a card can be picked up straight after the last drop, and lands where it was dropped', async ({ page }) => {
  // After a drop, the lifted copy flies to the card's new place for 180ms, over the cards below.
  // A card pressed in that time is the one picked up; the copy used to take the press, so
  // nothing moved.
  await page.goto('/pipeline');
  await expect(cardsIn(page, 'Lost').first()).toBeVisible();
  const [a, b, c] = await namesIn(page, 'Lost');
  const moves: string[] = [];
  page.on('request', (r) => {
    if (r.url().includes('/move')) moves.push(r.url());
  });

  // Three drops, each started the moment the one before is let go.
  await drag(page, card(page, a), card(page, c), 'bottom');
  await drag(page, card(page, a), card(page, c), 'top');
  await drag(page, card(page, c), card(page, b), 'top');
  await expect.poll(() => namesIn(page, 'Lost')).toEqual([c, b, a]);
  expect(moves).toHaveLength(3);

  await page.waitForLoadState('networkidle');
  await page.reload();
  await expect.poll(() => namesIn(page, 'Lost')).toEqual([c, b, a]);
});

test("the board's and the columns' figures change at once, before the server replies", async ({ page }) => {
  const { deal } = await newDeal('negotiation', { value: 100_000 });
  await page.goto('/pipeline');
  await expect(card(page, deal.name)).toBeVisible();
  const before = {
    count: await figure(page, 'Open deals').innerText(),
    value: await figure(page, 'Open pipeline').innerText(),
    won: await column(page, 'Won').locator('header b').innerText(),
  };
  await delayApi(page, 2500);
  const started = Date.now();
  await drag(page, card(page, deal.name), cardsIn(page, 'Won').first(), 'top');
  const toNumber = (text: string) => Number(text.replace(/[^\d]/g, ''));
  await expect
    .poll(async () => toNumber(await figure(page, 'Open deals').innerText()), { timeout: 1500 })
    .toBe(toNumber(before.count) - 1);
  expect(toNumber(await figure(page, 'Open pipeline').innerText())).toBe(toNumber(before.value) - 100_000);
  expect(toNumber(await column(page, 'Won').locator('header b').innerText())).toBe(toNumber(before.won) + 100_000);
  await expect(card(page, deal.name)).toContainText('Won Dec');
  expect(Date.now() - started).toBeLessThan(2500); // all of it before the reply
  await expect(page.getByText(/Moved to Won\. Close date set to .*\. .* is now a customer\./)).toBeVisible({
    timeout: 10_000,
  });
});

test("a deal added with a column's + starts at that stage, at the top", async ({ page }) => {
  const api = await apiClient();
  const org = await api.post<Organization>('/organizations', { name: uniqueName('Plus Org') });
  await api.dispose();
  const name = uniqueName('Added in Qualified');
  await page.goto('/pipeline');
  await page.getByRole('button', { name: 'Add deal in Qualified' }).click();
  const form = page.getByRole('dialog', { name: 'Add deal' });
  await expect(form.getByLabel('Stage')).toHaveValue('qualified');
  await expect(form.getByLabel('Probability')).toHaveValue('25');
  await form.getByLabel(/^Name/).fill(name);
  await form.getByLabel(/^Organization/).click();
  await page.getByPlaceholder('Search organizations', { exact: true }).fill(org.name);
  await page.getByRole('option', { name: org.name }).click();
  await form.getByLabel(/^Value/).fill('9,000');
  await form.getByRole('button', { name: 'Save' }).click();
  await expect(cardsIn(page, 'Qualified').first()).toContainText(name);
  await page.waitForLoadState('networkidle');
  await page.reload();
  await expect(cardsIn(page, 'Qualified').first()).toContainText(name);
  await expect(cardsIn(page, 'Qualified').first()).toContainText('25%');
});

test('late cards show the Late chip, and a deal won 40 days ago is in the table but not on the board', async ({
  page,
}) => {
  const api = await apiClient();
  const board = await api.get<Pipeline>('/pipeline');
  const late = board.columns.flatMap((c) => c.cards).filter((c) => c.is_late);
  expect(late.length).toBeGreaterThan(0);
  const day = new Date();
  day.setDate(day.getDate() - 40);
  const iso = `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}`;
  const { deal: old } = await newDeal('won', { close_date: iso });
  await api.dispose();

  await page.goto('/pipeline');
  const shown = card(page, late[0].name);
  await expect(shown).toContainText('Late');
  await expect(card(page, old.name)).toHaveCount(0);
  await page.goto(`/deals?q=${encodeURIComponent(old.name)}`);
  await expect(rows(page, 'Deals').first()).toContainText('Won');
});

test('Space, the arrow keys and Space move a card to another column', async ({ page }) => {
  const { deal } = await newDeal('new');
  await page.goto('/pipeline');
  const mine = card(page, deal.name);
  await mine.focus();
  await page.keyboard.press('Space');
  await page.waitForTimeout(150);
  await page.keyboard.press('ArrowRight');
  await page.waitForTimeout(250);
  await page.keyboard.press('Space');
  await expect(page.getByText('Moved to Qualified. Probability set to 25%.')).toBeVisible();
  await expect(column(page, 'Qualified').locator('[data-deal-id]').filter({ hasText: deal.name })).toHaveCount(1);
  const api = await apiClient();
  expect((await api.get<Deal>(`/deals/${deal.id}`)).stage).toBe('qualified');
  await api.dispose();
});

test('clicking a card opens its deal', async ({ page }) => {
  const { deal } = await newDeal('proposal');
  await page.goto('/pipeline');
  await card(page, deal.name).click();
  await expect(page).toHaveURL(new RegExp(`/deals/${deal.id}$`));
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(deal.name);
});
