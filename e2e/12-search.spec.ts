/**
 * Criterion 4: the top bar's search finds organizations, contacts and deals by any part of their
 * name, ignoring case, and opens each, with the mouse or with the keys (SH8, SH9).
 */
import type { Page } from '@playwright/test';
import type { ContactDetail, DealDetail, OrganizationDetail } from '../frontend/src/api/types';
import { expect, test } from './fixtures';
import { apiClient, uniqueName } from './helpers';

const box = (page: Page) => page.getByRole('banner').getByRole('combobox', { name: 'Search' });
const results = (page: Page) => page.getByRole('listbox', { name: 'Search results' });
const hit = (page: Page, group: string, name: string) =>
  results(page)
    .getByRole('group', { name: group })
    .getByRole('option')
    .filter({ has: page.getByText(name, { exact: true }) });

/** An organization, a contact and a deal whose names share a word no sample record has. */
async function threeRecords() {
  const word = uniqueName('Quillon').replace(' ', '');
  const api = await apiClient();
  const org = await api.post<OrganizationDetail>('/organizations', { name: `${word} Clinics`, industry: 'Healthcare' });
  const contact = await api.post<ContactDetail>('/contacts', { name: `Ada ${word}`, organization_id: org.id });
  const deal = await api.post<DealDetail>('/deals', {
    name: `${word} renewal`,
    organization_id: org.id,
    stage: 'proposal',
    value: 12000,
  });
  await api.dispose();
  return { word, org, contact, deal };
}

test('the top bar finds an organization, a contact and a deal by part of a name in another case', async ({ page }) => {
  const { word, org, contact, deal } = await threeRecords();
  await page.goto('/');
  // The middle of the word, in capitals.
  await box(page).fill(word.slice(2, -1).toUpperCase());
  await expect(results(page)).toBeVisible();
  await expect(hit(page, 'Organizations', org.name)).toContainText('Healthcare');
  await expect(hit(page, 'Contacts', contact.name)).toContainText(org.name);
  await expect(hit(page, 'Deals', deal.name)).toContainText(`${org.name} · Proposal`);
});

test('a result opens with the mouse, and another with the arrow keys and Enter, each clearing the box', async ({
  page,
}) => {
  const { word, org, contact, deal } = await threeRecords();
  await page.goto('/pipeline');

  await box(page).fill(word.toLowerCase());
  await hit(page, 'Contacts', contact.name).click();
  await expect(page).toHaveURL(`/contacts/${contact.id}`);
  await expect(page.getByRole('heading', { level: 1 })).toContainText(contact.name);
  await expect(box(page)).toHaveValue('');
  await expect(results(page)).toBeHidden();

  // The organization comes first, then the contact, then the deal.
  await box(page).fill(word);
  await expect(hit(page, 'Deals', deal.name)).toBeVisible();
  await expect(hit(page, 'Organizations', org.name)).toHaveAttribute('aria-selected', 'true');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  await expect(hit(page, 'Deals', deal.name)).toHaveAttribute('aria-selected', 'true');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(`/deals/${deal.id}`);
  await expect(page.getByRole('heading', { level: 1 })).toContainText(deal.name);
  await expect(box(page)).toHaveValue('');

  await box(page).fill(word);
  await hit(page, 'Organizations', org.name).click();
  await expect(page).toHaveURL(`/organizations/${org.id}`);
});

test('Escape closes the results, and text with no matches says so', async ({ page }) => {
  await page.goto('/deals');
  await box(page).fill('zzqx no such name');
  await expect(page.getByText('No matches for "zzqx no such name"')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByText('No matches for "zzqx no such name"')).toBeHidden();
  await expect(box(page)).toHaveValue('zzqx no such name');
  await expect(box(page)).toBeFocused();
});
