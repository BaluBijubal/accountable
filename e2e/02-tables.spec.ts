/**
 * Criterion 2: records can be added, found, sorted, edited and deleted from their tables, and
 * every change is still there after a refresh and in a new backend. Deleting asks first and keeps
 * linked records, unlinked. The reset command brings back the sample data.
 */
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { apiClient, firstColumn, reseed, rows, secondBackend, uniqueName } from './helpers';

test.beforeAll(() => {
  reseed();
});

async function search(page: Page, label: string, text: string) {
  await page.getByRole('searchbox', { name: label }).fill(text);
}

/** Click each heading and check the table shows the server's order for it, both ways. */
async function checkSorting(page: Page, table: string, columns: [string, string][], path: string, defaultSort: string) {
  const api = await apiClient();
  const header = (heading: string) =>
    page.getByRole('table', { name: table }).getByRole('button', { name: heading, exact: true });
  for (const [heading, key] of columns) {
    const seen = new Set<string>();
    for (let click = 0; click < 2; click++) {
      await header(heading).click();
      await expect.poll(() => new URL(page.url()).searchParams.get('sort') ?? defaultSort).toBe(key);
      const dir = new URL(page.url()).searchParams.get('dir') ?? 'asc';
      seen.add(dir);
      await expect(page.getByRole('columnheader', { name: heading, exact: true })).toHaveAttribute(
        'aria-sort',
        dir === 'asc' ? 'ascending' : 'descending',
      );
      const expected = await api.get<{ items: { name: string }[] }>(`${path}?sort=${key}&dir=${dir}`);
      await expect.poll(() => firstColumn(page, table)).toEqual(expected.items.map((r) => r.name));
    }
    expect([...seen].sort()).toEqual(['asc', 'desc']);
  }
  await api.dispose();
}

/** Choose a record in a picker: open it, search, and take the first match. */
async function pick(page: Page, trigger: ReturnType<Page['getByLabel']>, text: string) {
  await trigger.click();
  // The picker's search box is in a popover at the end of the page, after the table's own.
  await page
    .getByPlaceholder(/^Search /)
    .last()
    .fill(text);
  const list = page.getByRole('listbox', { name: 'Suggestions' });
  await expect(list.getByRole('option').first()).toBeVisible();
  const name = (await list.getByRole('option').first().innerText()).trim();
  await list.getByRole('option').first().click();
  return name;
}

/** The dialog's words, as a person reads them. */
async function dialogText(page: Page) {
  return (await page.getByRole('alertdialog').innerText())
    .replace(/\s+/g, ' ')
    .replace(/ Cancel Delete$/, '')
    .trim();
}

test('organizations: add, search, sort, page, edit and delete', async ({ page }) => {
  const name = uniqueName('Northwind Clinics');
  await page.goto('/organizations');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Organizations · 30');

  // Add
  await page.getByRole('button', { name: 'Add organization' }).click();
  const form = page.getByRole('dialog', { name: 'Add organization' });
  await form.getByLabel(/^Name/).fill(name);
  await form.getByLabel('Industry').fill('Healthcare');
  await form.getByLabel('Website').fill('https://northwind.example');
  await form.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Organization added.')).toBeVisible();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Organizations · 31');

  // Search
  await search(page, 'Search organizations', name.slice(-8).toUpperCase());
  await expect(rows(page, 'Organizations')).toHaveCount(1);
  await expect(rows(page, 'Organizations').first()).toContainText(name);
  await expect(page).toHaveURL(/q=/);
  await search(page, 'Search organizations', '');
  await expect(rows(page, 'Organizations')).toHaveCount(25);

  // Sort by every column
  await checkSorting(
    page,
    'Organizations',
    [
      ['Name', 'name'],
      ['Industry', 'industry'],
      ['Website', 'website'],
      ['Contacts', 'contacts'],
      ['Open deals', 'open_deals'],
      ['Open value', 'open_value'],
    ],
    '/organizations',
    'name',
  );

  // Page with Next, Previous and a page number
  const pager = page.getByRole('navigation', { name: 'Pages' });
  await expect(pager).toContainText('1–25 of 31');
  await pager.getByRole('button', { name: 'Next' }).click();
  await expect(pager).toContainText('26–31 of 31');
  await expect(rows(page, 'Organizations')).toHaveCount(6);
  await pager.getByRole('button', { name: 'Previous' }).click();
  await expect(pager).toContainText('1–25 of 31');
  await pager.getByRole('button', { name: 'Page 2' }).click();
  await expect(pager).toContainText('26–31 of 31');
  await expect(page).toHaveURL(/page=2/);

  // Edit
  await search(page, 'Search organizations', name);
  const row = rows(page, 'Organizations').first();
  await expect(row).toContainText(name);
  await row.getByRole('button', { name: 'Edit' }).click();
  const edit = page.getByRole('dialog', { name: 'Edit organization' });
  await expect(edit.getByLabel(/^Name/)).toHaveValue(name);
  await edit.getByLabel('Industry').fill('Logistics');
  await edit.getByRole('button', { name: 'Save' }).click();
  await expect(row).toContainText('Logistics');

  // Saved: after a refresh, and in a new backend on the same file
  await page.reload();
  await expect(rows(page, 'Organizations').first()).toContainText('Logistics');
  const second = await secondBackend();
  try {
    const api = await apiClient(second.url);
    const found = await api.get<{ items: { name: string; industry: string }[] }>(
      `/organizations?q=${encodeURIComponent(name)}`,
    );
    expect(found.items).toEqual([expect.objectContaining({ name, industry: 'Logistics' })]);
    await api.dispose();
  } finally {
    second.stop();
  }

  // Delete
  await rows(page, 'Organizations').first().getByRole('button', { name: 'Delete' }).click();
  const confirm = page.getByRole('alertdialog');
  await expect(confirm).toContainText(`Delete ${name}?`);
  await expect(confirm).toContainText("This can't be undone.");
  await expect(confirm.getByRole('button', { name: 'Cancel' })).toBeFocused();
  await confirm.getByRole('button', { name: 'Delete' }).click();
  await expect(page.getByText(`No organizations match "${name}"`)).toBeVisible();
  await page.reload();
  await expect(page.getByText(`No organizations match "${name}"`)).toBeVisible();
});

test('contacts: add, search, sort, page, edit and delete', async ({ page }) => {
  const name = uniqueName('Avery Quill');
  await page.goto('/contacts');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Contacts · 90');

  await page.getByRole('button', { name: 'Add contact' }).click();
  const form = page.getByRole('dialog', { name: 'Add contact' });
  await form.getByLabel(/^Name/).fill(name);
  await form.getByLabel('Job title').fill('Head of Finance');
  await form.getByLabel('Email').fill('avery@quill.example');
  await expect(form.getByLabel('Status')).toHaveValue('lead');
  await form.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Contact added.')).toBeVisible();

  await search(page, 'Search contacts', name);
  await expect(rows(page, 'Contacts')).toHaveCount(1);
  await expect(rows(page, 'Contacts').first()).toContainText('No organization');
  await search(page, 'Search contacts', '');

  await checkSorting(
    page,
    'Contacts',
    [
      ['Name', 'name'],
      ['Organization', 'organization'],
      ['Job title', 'job_title'],
      ['Email', 'email'],
      ['Phone', 'phone'],
      ['Status', 'status'],
    ],
    '/contacts',
    'name',
  );

  const pager = page.getByRole('navigation', { name: 'Pages' });
  await pager.getByRole('button', { name: 'Page 4' }).click();
  await expect(pager).toContainText('76–91 of 91');
  await pager.getByRole('button', { name: 'Previous' }).click();
  await expect(pager).toContainText('51–75 of 91');
  await pager.getByRole('button', { name: 'Next' }).click();
  await expect(pager).toContainText('76–91 of 91');

  await search(page, 'Search contacts', name);
  await expect(rows(page, 'Contacts')).toHaveCount(1);
  await expect(rows(page, 'Contacts').first()).toContainText(name);
  await rows(page, 'Contacts').first().getByRole('button', { name: 'Edit' }).click();
  const edit = page.getByRole('dialog', { name: 'Edit contact' });
  await edit.getByLabel('Status').selectOption('qualified');
  await edit.getByRole('button', { name: 'Save' }).click();
  await expect(rows(page, 'Contacts').first()).toContainText('Qualified');
  await page.reload();
  await expect(rows(page, 'Contacts').first()).toContainText('Qualified');

  await rows(page, 'Contacts').first().getByRole('button', { name: 'Delete' }).click();
  await expect.poll(() => dialogText(page)).toBe(`Delete ${name}? This can't be undone.`);
  await page.getByRole('alertdialog').getByRole('button', { name: 'Delete' }).click();
  await expect(page.getByText(`No contacts match "${name}"`)).toBeVisible();
});

test('deals: add, search, sort, page, edit and delete', async ({ page }) => {
  const name = uniqueName('Pilot rollout');
  await page.goto('/deals');
  // The count joins the title once the table has loaded.
  await expect(page.getByRole('heading', { level: 1 })).toContainText('·');
  const start = Number((await page.getByRole('heading', { level: 1 }).innerText()).split('·')[1].replace(/,/g, ''));

  // A new deal needs a name, an organization and a value.
  await page.getByRole('button', { name: 'Add deal' }).click();
  const form = page.getByRole('dialog', { name: 'Add deal' });
  await form.getByRole('button', { name: 'Save' }).click();
  await expect(form.getByRole('alert')).toHaveText(['Enter a name', 'Choose an organization', 'Enter a value']);

  await form.getByLabel(/^Name/).fill(name);
  await pick(page, form.getByLabel(/^Organization/), 'a');
  await form.getByLabel(/^Value/).fill('12,500');
  await form.getByLabel('Close date').fill('2027-03-15');
  await form.getByRole('button', { name: 'Save' }).click();
  await expect(form).toBeHidden();
  await expect(page.getByText('Deal added.')).toBeVisible();

  await search(page, 'Search deals', name);
  const row = rows(page, 'Deals').first();
  await expect(row).toContainText(name);
  await expect(row).toContainText('$12,500');
  await expect(row).toContainText('10%');
  await expect(row).toContainText('Mar 15, 2027');
  await search(page, 'Search deals', '');

  await checkSorting(
    page,
    'Deals',
    [
      ['Name', 'name'],
      ['Organization', 'organization'],
      ['Main contact', 'contact'],
      ['Stage', 'stage'],
      ['Value', 'value'],
      ['Probability', 'probability'],
      ['Close date', 'close_date'],
    ],
    '/deals',
    'close_date',
  );

  const pager = page.getByRole('navigation', { name: 'Pages' });
  await expect(pager).toContainText(`1–25 of ${start + 1}`);
  await pager.getByRole('button', { name: 'Next' }).click();
  await expect(pager).toContainText(`26–50 of ${start + 1}`);

  await search(page, 'Search deals', name);
  await expect(rows(page, 'Deals')).toHaveCount(1);
  await expect(rows(page, 'Deals').first()).toContainText(name);
  await rows(page, 'Deals').first().getByRole('button', { name: 'Edit' }).click();
  const edit = page.getByRole('dialog', { name: 'Edit deal' });
  await expect(edit.getByLabel(/^Value/)).toHaveValue('12,500');
  await edit.getByLabel('Stage').selectOption('proposal');
  await expect(edit.getByLabel('Probability')).toHaveValue('50');
  await edit.getByLabel(/^Value/).fill('15000');
  await edit.getByRole('button', { name: 'Save' }).click();
  await expect(rows(page, 'Deals').first()).toContainText('Proposal');
  await expect(rows(page, 'Deals').first()).toContainText('$15,000');
  await page.reload();
  await expect(rows(page, 'Deals').first()).toContainText('$15,000');
  await expect(rows(page, 'Deals').first()).toContainText('50%');

  await rows(page, 'Deals').first().getByRole('button', { name: 'Delete' }).click();
  await expect(page.getByRole('alertdialog')).toContainText(`Delete ${name}?`);
  await expect(page.getByRole('alertdialog')).toContainText('Its 1 activity will be deleted.');
  await page.getByRole('alertdialog').getByRole('button', { name: 'Delete' }).click();
  await expect(page.getByText(`No deals match "${name}"`)).toBeVisible();
});

test('deleting says what happens to linked records, and keeps them unlinked', async ({ page }) => {
  const api = await apiClient();
  const orgName = uniqueName('Delete Me Co');
  const org = await api.post('/organizations', { name: orgName });
  const person = await api.post('/contacts', { name: uniqueName('Linked Person'), organization_id: org.id });
  const deal = await api.post('/deals', {
    name: uniqueName('Linked deal'),
    organization_id: org.id,
    contact_id: person.id,
    value: 5000,
  });
  await api.post('/activities', { description: 'Called them', contact_id: person.id });
  await api.post('/activities', { description: 'Sent a quote', contact_id: person.id });

  await page.goto(`/organizations?q=${encodeURIComponent(orgName)}`);
  await rows(page, 'Organizations').first().getByRole('button', { name: 'Delete' }).click();
  await expect
    .poll(() => dialogText(page))
    .toBe(`Delete ${orgName}? Its 1 contact and 1 deal will be kept, with no organization. This can't be undone.`);
  await page.getByRole('alertdialog').getByRole('button', { name: 'Delete' }).click();
  await expect(page.getByText(`No organizations match`)).toBeVisible();

  await page.goto(`/contacts/${person.id}`);
  await expect(page.getByText('No organization')).toBeVisible();
  await page.getByRole('main').getByRole('button', { name: 'Delete', exact: true }).click();
  await expect
    .poll(() => dialogText(page))
    .toBe(
      `Delete ${person.name}? The 1 deal with ${person.name} as main contact will be kept, with no main contact. The 2 activities logged on ${person.name} will be deleted. This can't be undone.`,
    );
  await page.getByRole('alertdialog').getByRole('button', { name: 'Delete' }).click();
  await expect(page).toHaveURL(/\/contacts$/); // deleting from a page goes back to its table (DE3)

  const kept = await api.get(`/deals/${deal.id}`);
  expect(kept.organization).toBeNull();
  expect(kept.contact).toBeNull();
  await api.dispose();
});

test('search and sort survive a refresh and Back', async ({ page }) => {
  await page.goto('/deals');
  await page.getByRole('table', { name: 'Deals' }).getByRole('button', { name: 'Value', exact: true }).click();
  await page.getByRole('table', { name: 'Deals' }).getByRole('button', { name: 'Value', exact: true }).click();
  await search(page, 'Search deals', 'subscription');
  await expect(page).toHaveURL(/q=subscription/);
  await expect(page).toHaveURL(/sort=value&dir=desc/);
  // The old rows stay on screen while the search loads: wait for the searched ones.
  await expect
    .poll(async () => (await firstColumn(page, 'Deals')).every((name) => /subscription/i.test(name)))
    .toBe(true);
  const shown = await firstColumn(page, 'Deals');

  await page.reload();
  await expect(page.getByRole('searchbox', { name: 'Search deals' })).toHaveValue('subscription');
  await expect.poll(() => firstColumn(page, 'Deals')).toEqual(shown);

  await rows(page, 'Deals').first().getByRole('link').first().click();
  await expect(page).toHaveURL(/\/deals\/\d+$/);
  await page.goBack();
  await expect(page.getByRole('searchbox', { name: 'Search deals' })).toHaveValue('subscription');
  await expect.poll(() => firstColumn(page, 'Deals')).toEqual(shown);
});

test('running the seed command, then refreshing, brings back the sample data', async ({ page }) => {
  const api = await apiClient();
  const name = uniqueName('Gone After Reset');
  await api.post('/organizations', { name });
  await page.goto('/organizations');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Organizations · 31');
  expect(reseed()).toContain('Loaded 30 organizations');
  await page.reload();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Organizations · 30');
  const found = await api.get(`/organizations?q=${encodeURIComponent(name)}`);
  expect(found.total).toBe(0);
  await api.dispose();
});
