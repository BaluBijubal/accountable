/**
 * Criterion 3: who added each record and who last changed it (PE1 to PE3, SD8). The stand-in
 * people make the changes: Robin Voss and Tess Marsh have display names, sam@example.com has none,
 * so their email shows. The sample data has no person behind it. The menu shows each one's initials.
 */
import type { Locator, Page } from '@playwright/test';
import type { ContactDetail, OrganizationDetail, OrganizationPage } from '../frontend/src/api/types';
import { expect, ROBIN, SAM, TESS, test } from './fixtures';
import { API, apiClient, reseed, uniqueName } from './helpers';

test.beforeAll(() => {
  reseed();
});

const DATE = String.raw`[A-Z][a-z]{2} \d{1,2}, \d{4}`;

/** The value beside a label in a record's Details. */
const detail = (page: Page, label: string) =>
  page
    .getByRole('region', { name: 'Details' })
    .locator('dt', { hasText: label })
    .locator('xpath=following-sibling::dd[1]');

const entry = (page: Page, description: string) =>
  page.getByRole('region', { name: 'Timeline' }).getByRole('listitem').filter({ hasText: description });

test('a record added by Robin Voss and changed by Tess Marsh shows both names (PE2, PE3)', async ({ page }) => {
  const robin = await apiClient();
  const tess = await apiClient(API, TESS);
  const org = await robin.post<OrganizationDetail>('/organizations', { name: uniqueName('Northwind Clinics') });
  await tess.patch(`/organizations/${org.id}`, { industry: 'Healthcare' });
  await robin.dispose();
  await tess.dispose();

  await page.goto(`/organizations/${org.id}`);
  await expect(detail(page, 'Added')).toHaveText(new RegExp(`^Robin Voss · ${DATE}$`));
  await expect(detail(page, 'Last changed')).toHaveText(new RegExp(`^Tess Marsh · ${DATE}$`));
});

test('a timeline entry and Recent activity show who added each entry (AC2, DB6)', async ({ page }) => {
  const robin = await apiClient();
  const tess = await apiClient(API, TESS);
  const contact = await robin.post<ContactDetail>('/contacts', { name: uniqueName('Priya Natarajan') });
  const description = uniqueName('Talked through the renewal');
  await tess.post('/activities', { type: 'call', description, contact_id: contact.id });
  await robin.dispose();
  await tess.dispose();

  await page.goto(`/contacts/${contact.id}`);
  await expect(entry(page, description)).toContainText(new RegExp(`${DATE} at \\d{1,2}:\\d{2} [AP]M · Tess Marsh`));

  await page.goto('/');
  const recent = page.getByRole('region', { name: 'Recent activity' }).getByRole('listitem').first();
  await expect(recent).toContainText(description);
  await expect(recent).toContainText('· Tess Marsh');
});

/**
 * The room, in pixels, on each side of the "·" in an element: from the end of the text before it to
 * the dot, and from the dot to the start of the text after it.
 */
const roomAroundDot = (locator: Locator) =>
  locator.evaluate((element) => {
    const glyphs: { text: string; left: number; right: number }[] = [];
    const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const text = node.textContent ?? '';
      for (let i = 0; i < text.length; i++) {
        if (!text[i].trim()) continue;
        const range = document.createRange();
        range.setStart(node, i);
        range.setEnd(node, i + 1);
        const box = range.getBoundingClientRect();
        glyphs.push({ text: text[i], left: box.left, right: box.right });
      }
    }
    const dot = glyphs.findIndex((glyph) => glyph.text === '·');
    return [glyphs[dot].left - glyphs[dot - 1].right, glyphs[dot + 1].left - glyphs[dot].right];
  });

test('the dot between a name and its date or time has room on both sides (PE3)', async ({ page }) => {
  const robin = await apiClient();
  const tess = await apiClient(API, TESS);
  const contact = await robin.post<ContactDetail>('/contacts', { name: uniqueName('Ines Moreau') });
  const description = uniqueName('Sent the proposal');
  await tess.post('/activities', { type: 'email', description, contact_id: contact.id });
  await robin.dispose();
  await tess.dispose();
  // Instrument Sans' own space is about 2.5px here, too little to read beside the dot.
  const ROOM = 4;

  await page.goto(`/contacts/${contact.id}`);
  for (const line of [detail(page, 'Added'), entry(page, description).locator('time').locator('..')]) {
    await expect(line).toContainText('·');
    for (const room of await roomAroundDot(line)) expect(room).toBeGreaterThanOrEqual(ROOM);
  }

  await page.goto('/');
  const recent = page
    .getByRole('region', { name: 'Recent activity' })
    .getByRole('listitem')
    .filter({ hasText: description })
    .locator('time');
  await expect(recent).toBeVisible();
  // The spec's own time, short enough that the name stays beside it on any day.
  await recent.evaluate((element) => {
    element.textContent = 'Dec 1, 2026 at 3:20 PM';
  });
  for (const room of await roomAroundDot(recent.locator('..'))) expect(room).toBeGreaterThanOrEqual(ROOM);
});

test.describe('signed in as a person with no display name', () => {
  test.use({ signedInAs: SAM });

  test('a change through the screen shows their email (PE1)', async ({ page }) => {
    const robin = await apiClient();
    const org = await robin.post<OrganizationDetail>('/organizations', { name: uniqueName('Halden Logistics') });
    await robin.dispose();

    await page.goto(`/organizations/${org.id}`);
    await page.getByRole('button', { name: 'Edit' }).click();
    const edit = page.getByRole('dialog', { name: 'Edit organization' });
    await edit.getByLabel('Industry').fill('Logistics');
    await edit.getByRole('button', { name: 'Save' }).click();
    await expect(edit).toBeHidden();

    await expect(detail(page, 'Added')).toHaveText(new RegExp(`^Robin Voss · ${DATE}$`));
    await expect(detail(page, 'Last changed')).toHaveText(new RegExp(`^${SAM} · ${DATE}$`));
  });
});

test('Recent activity keeps a name whole after the longest time, moving it under the time if need be (DB6)', async ({
  page,
}) => {
  await page.goto('/');
  const entry = page.getByRole('region', { name: 'Recent activity' }).getByRole('listitem').first();
  const time = entry.locator('time');
  await expect(time).toBeVisible();
  // As long as a time gets, which leaves too little room beside it for most names.
  await time.evaluate((element) => {
    element.textContent = 'Dec 13, 2026 at 12:46 PM';
  });
  // One box: the name never breaks between its words, beside the time or under it.
  const name = entry.locator('time + span');
  await expect(name).toContainText(/[A-Za-z]/);
  expect(await name.evaluate((element) => element.getClientRects().length)).toBe(1);
});

test('the sample data shows "Sample data" where a name would be (SD8)', async ({ page }) => {
  reseed();
  const api = await apiClient();
  const org = (await api.get<OrganizationPage>('/organizations?sort=name&dir=asc')).items[0];
  await api.dispose();

  await page.goto(`/organizations/${org.id}`);
  await expect(detail(page, 'Added')).toHaveText(new RegExp(`^Sample data · ${DATE}$`));
  await expect(detail(page, 'Last changed')).toHaveText(new RegExp(`^Sample data · ${DATE}$`));
  await expect(page.getByRole('region', { name: 'Timeline' }).getByRole('listitem').first()).toContainText(
    '· Sample data',
  );

  await page.goto('/');
  await expect(page.getByRole('region', { name: 'Recent activity' }).getByRole('listitem').first()).toContainText(
    '· Sample data',
  );
});

const PEOPLE = [
  [ROBIN, 'Robin Voss', 'RV'],
  [TESS, 'Tess Marsh', 'TM'],
  [SAM, SAM, 'S'],
] as const;

for (const [email, name, letters] of PEOPLE) {
  test.describe(`signed in as ${email}`, () => {
    test.use({ signedInAs: email });

    test(`the menu's button shows ${letters} and is named after them, and the menu shows the name and email (SH10)`, async ({
      page,
    }) => {
      await page.goto('/');
      const button = page.getByRole('banner').getByRole('button', { name });
      await expect(button).toHaveText(letters);
      await button.click();
      const menu = page.getByRole('menu');
      await expect(menu.getByText(name, { exact: true })).toHaveCount(1);
      // Without a display name, the name is the email, so it shows once.
      await expect(menu.getByText(email, { exact: true })).toHaveCount(1);
    });
  });
}
