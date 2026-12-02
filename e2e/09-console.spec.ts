/**
 * Criterion 9's automated part: every screen, form and dialog opens with no console errors or
 * warnings (QA1); axe finds no serious or critical problems on any screen, contrast included
 * (QA3); and no request goes beyond the computer (RN6, checked by the fixture on every test).
 * Both tests run in light and dark mode (SH7).
 * The rest of criterion 9 is a person using Accountable end to end: see docs/STATUS.md.
 */
import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import type { DealPage } from '../frontend/src/api/types';
import { expect, expectMode, test, type Mode } from './fixtures';
import { apiClient, reseed, rows } from './helpers';

test.beforeAll(() => {
  reseed();
});

// With motion off, axe reads each dialog as it settles, not halfway through fading in.
test.use({ reducedMotion: 'reduce' });

async function records() {
  const api = await apiClient();
  const deal = (await api.get<DealPage>('/deals?sort=value&dir=desc')).items.find(
    (d) => d.contact && d.stage === 'proposal',
  )!;
  await api.dispose();
  return deal;
}

/** axe on the page, or only on the open dialog: the page behind a dialog is dimmed and inert. */
async function axe(page: Page, where: string) {
  let builder = new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']);
  const dialogs = await page.locator('[role=dialog], [role=alertdialog]').count();
  if (dialogs) builder = builder.include('[role=dialog], [role=alertdialog]');
  const results = await builder.analyze();
  const serious = results.violations
    .filter((v) => v.impact === 'serious' || v.impact === 'critical')
    .map(
      (v) =>
        `${v.id} (${v.impact}): ${v.help} — ${v.nodes
          .slice(0, 3)
          .map((n) => n.target.join(' '))
          .join(' | ')}`,
    );
  expect(serious, `axe on ${where}`).toEqual([]);
}

async function everyScreen(page: Page, mode: Mode) {
  const deal = await records();
  const screens: [string, string, () => Promise<void>][] = [
    ['Dashboard', '/', () => expect(page.getByRole('img', { name: /^Sales funnel/ })).toBeVisible()],
    ['Organizations', '/organizations', () => expect(rows(page, 'Organizations').first()).toBeVisible()],
    [
      'an organization',
      `/organizations/${deal.organization!.id}`,
      () => expect(page.getByRole('region', { name: 'Timeline' })).toBeVisible(),
    ],
    ['Contacts', '/contacts', () => expect(rows(page, 'Contacts').first()).toBeVisible()],
    [
      'a contact',
      `/contacts/${deal.contact!.id}`,
      () => expect(page.getByRole('region', { name: 'Timeline' })).toBeVisible(),
    ],
    ['Deals', '/deals', () => expect(rows(page, 'Deals').first()).toBeVisible()],
    ['a deal', `/deals/${deal.id}`, () => expect(page.getByRole('region', { name: 'Timeline' })).toBeVisible()],
    ['Pipeline', '/pipeline', () => expect(page.locator('[data-stage=new] [data-deal-id]').first()).toBeVisible()],
    ['Page not found', '/nowhere', () => expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible()],
  ];
  for (const [name, path, ready] of screens) {
    await page.goto(path);
    await ready();
    await expectMode(page, mode);
    await page.waitForTimeout(200);
    await axe(page, name);
  }
}

async function everyDialog(page: Page, mode: Mode) {
  const deal = await records();
  const open = async (button: string, dialog: string, role: 'dialog' | 'alertdialog' = 'dialog') => {
    await page.getByRole('button', { name: button, exact: true }).first().click();
    const shown = page.getByRole(role, { name: dialog });
    await expect(shown).toBeVisible();
    await page.waitForTimeout(250);
    await axe(page, dialog);
    return shown;
  };
  const close = async () => {
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page.getByRole('alertdialog')).toHaveCount(0);
  };

  await page.goto('/organizations');
  await expect(rows(page, 'Organizations').first()).toBeVisible();
  await expectMode(page, mode);
  await open('Add organization', 'Add organization');
  await close();
  await rows(page, 'Organizations').first().getByRole('button', { name: 'Edit' }).click();
  await expect(page.getByRole('dialog', { name: 'Edit organization' })).toBeVisible();
  await close();
  await rows(page, 'Organizations').first().getByRole('button', { name: 'Delete' }).click();
  await expect(page.getByRole('alertdialog')).toBeVisible();
  await axe(page, 'the delete dialog');
  await close();

  await page.goto('/contacts');
  await expect(rows(page, 'Contacts').first()).toBeVisible();
  const form = await open('Add contact', 'Add contact');
  await form.getByLabel('Organization').click();
  await expect(page.getByRole('listbox', { name: 'Suggestions' })).toBeVisible();
  await axe(page, 'the organization picker');
  await page.keyboard.press('Escape');
  await form.getByLabel(/^Name/).fill('Someone');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('alertdialog', { name: 'Discard changes?' })).toBeVisible();
  await axe(page, 'Discard changes?');
  await page.getByRole('button', { name: 'Discard' }).click();

  await page.goto('/deals');
  await expect(rows(page, 'Deals').first()).toBeVisible();
  const add = await open('Add deal', 'Add deal');
  await add.getByRole('button', { name: 'Save' }).click();
  await expect(add.getByRole('alert').first()).toBeVisible();
  await axe(page, 'the deal form with its messages');
  await close();

  await page.goto(`/deals/${deal.id}`);
  await expect(page.getByRole('region', { name: 'Timeline' })).toBeVisible();
  await open('Log activity', 'Log activity');
  await close();
  await open('Edit', 'Edit deal');
  await close();

  await page.goto('/pipeline');
  await expect(page.locator('[data-stage=new] [data-deal-id]').first()).toBeVisible();
  await open('Add deal in Proposal', 'Add deal');
  await close();
}

for (const mode of ['light', 'dark'] as const) {
  test.describe(`in ${mode} mode`, () => {
    test.use({ mode });
    test('every screen opens cleanly and passes axe', ({ page }) => everyScreen(page, mode));
    test('every form and dialog opens cleanly and passes axe', ({ page }) => everyDialog(page, mode));
  });
}
