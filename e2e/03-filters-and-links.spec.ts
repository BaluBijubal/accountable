/** Criterion 3: contacts can be filtered by status, and each record's page shows the records it's linked to. */
import type { Page } from '@playwright/test';
import type {
  ContactDetail,
  ContactPage,
  DealPage,
  OrganizationDetail,
  OrganizationPage,
} from '../frontend/src/api/types';
import { expect, test } from './fixtures';
import { apiClient, reseed, rows, uniqueName } from './helpers';

test.beforeAll(() => {
  reseed();
});

const filter = (page: Page) => page.getByRole('radiogroup', { name: 'Status' });

async function counts(page: Page) {
  const out: Record<string, number> = {};
  for (const [label, key] of [
    ['All', 'all'],
    ['Lead', 'lead'],
    ['Qualified', 'qualified'],
    ['Customer', 'customer'],
  ]) {
    const text = await filter(page)
      .getByRole('radio', { name: new RegExp(`^${label}`) })
      .innerText();
    out[key] = Number(text.replace(/[^\d]/g, ''));
  }
  return out;
}

test('the status filter shows its counts, alone and with a search', async ({ page }) => {
  const api = await apiClient();
  const all = await api.get<ContactPage>('/contacts');
  await page.goto('/contacts');
  await expect.poll(() => counts(page)).toEqual(all.status_counts);

  await filter(page)
    .getByRole('radio', { name: /^Customer/ })
    .click();
  await expect(page).toHaveURL(/status=customer/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(`Contacts · ${all.status_counts.customer}`);
  const statuses = await rows(page, 'Contacts').locator('td:nth-child(6)').allInnerTexts();
  expect(new Set(statuses.map((s) => s.trim()))).toEqual(new Set(['Customer']));

  await page.getByRole('searchbox', { name: 'Search contacts' }).fill('an');
  const searched = await api.get<ContactPage>('/contacts?q=an');
  await expect.poll(() => counts(page)).toEqual(searched.status_counts);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(`Contacts · ${searched.status_counts.customer}`);
  await expect(page).toHaveURL(/q=an/);
  await expect(page).toHaveURL(/status=customer/);

  await filter(page).getByRole('radio', { name: /^All/ }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(`Contacts · ${searched.status_counts.all}`);
  await api.dispose();
});

test("an organization's page lists its contacts, deals and figures", async ({ page }) => {
  const api = await apiClient();
  const list = await api.get<OrganizationPage>('/organizations?sort=open_value&dir=desc');
  const org = await api.get<OrganizationDetail>(`/organizations/${list.items[0].id}`);
  await page.goto(`/organizations/${org.id}`);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(org.name);
  const money = (n: number) => `$${n.toLocaleString('en-US')}`;
  // Each figure read beside its label: a deal in the list can have the same value as a figure.
  const figure = (label: string) => page.getByText(label, { exact: true }).locator('..');
  await expect(figure('Open pipeline')).toContainText(money(org.open_value));
  await expect(figure('Revenue won')).toContainText(money(org.won_value));

  const contacts = page.getByRole('region', { name: 'Contacts' });
  for (const c of org.contacts) await expect(contacts.getByRole('link', { name: c.name })).toBeVisible();
  const deals = page.getByRole('region', { name: 'Deals' });
  for (const d of org.deals) await expect(deals.getByRole('link', { name: d.name, exact: true })).toBeVisible();
  await api.dispose();
});

test("a contact's page shows their organization and deals; a deal's page shows its organization and main contact", async ({
  page,
}) => {
  const api = await apiClient();
  const deals = await api.get<DealPage>('/deals?sort=value&dir=desc');
  const deal = deals.items.find((d) => d.contact && d.organization)!;
  const contact = await api.get<ContactDetail>(`/contacts/${deal.contact!.id}`);

  await page.goto(`/contacts/${contact.id}`);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(contact.name);
  await expect(page.getByRole('link', { name: contact.organization!.name })).toBeVisible();
  for (const d of contact.deals) await expect(page.getByRole('link', { name: d.name, exact: true })).toBeVisible();

  await page.goto(`/deals/${deal.id}`);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(deal.name);
  await expect(page.getByRole('link', { name: deal.organization!.name })).toBeVisible();
  await expect(page.getByRole('link', { name: deal.contact!.name })).toBeVisible();
  await api.dispose();
});

test('linked names open their records', async ({ page }) => {
  await page.goto('/deals');
  const first = rows(page, 'Deals')
    .filter({ has: page.locator('td:nth-child(3) a') })
    .first();
  const org = (await first.locator('td:nth-child(2) a').innerText()).trim();
  const person = (await first.locator('td:nth-child(3) a').innerText()).trim();
  const dealName = (await first.locator('td:first-child a').innerText()).trim();

  await first.locator('td:nth-child(2) a').click();
  await expect(page).toHaveURL(/\/organizations\/\d+$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(org);
  await expect(page.getByRole('link', { name: 'Organizations' }).first()).toHaveAttribute('aria-current', 'page');

  await page.getByRole('link', { name: person }).first().click();
  await expect(page).toHaveURL(/\/contacts\/\d+$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(person);

  await page.getByRole('link', { name: dealName, exact: true }).first().click();
  await expect(page).toHaveURL(/\/deals\/\d+$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(dealName);

  await page.getByRole('main').getByRole('link', { name: org }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(org);
});

test('the picker adds an organization from the contact form', async ({ page }) => {
  const person = uniqueName('Robin Vale');
  const orgName = uniqueName('Brand New Org');
  await page.goto('/contacts');
  await page.getByRole('button', { name: 'Add contact' }).click();
  const form = page.getByRole('dialog', { name: 'Add contact' });
  await form.getByLabel(/^Name/).fill(person);
  await form.getByLabel('Organization').click();
  await page.getByPlaceholder('Search organizations', { exact: true }).fill(orgName);
  await page.getByRole('option', { name: `Add "${orgName}"` }).click();
  await expect(form.getByLabel('Organization')).toHaveText(orgName);
  await form.getByRole('button', { name: 'Save' }).click();

  await page.getByRole('searchbox', { name: 'Search contacts' }).fill(person);
  await expect(rows(page, 'Contacts')).toHaveCount(1);
  await expect(rows(page, 'Contacts').first()).toContainText(orgName);
  await rows(page, 'Contacts').first().getByRole('link', { name: orgName }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(orgName);
  await expect(page.getByRole('link', { name: person })).toBeVisible();
});
