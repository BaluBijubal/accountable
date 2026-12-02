/**
 * Criterion 5: activities and follow-ups appear in the right timelines, newest first, with an entry
 * for each change of stage. One logged on a deal also shows for its main contact and organization.
 */
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { apiClient, reseed, uniqueName } from './helpers';

test.beforeAll(() => {
  reseed();
});

const timeline = (page: Page) => page.getByRole('region', { name: 'Timeline' });
const entries = (page: Page) => timeline(page).getByRole('listitem');

async function logActivity(
  page: Page,
  description: string,
  type: 'Note' | 'Call' | 'Email' = 'Call',
  followUp?: string,
) {
  await page.getByRole('button', { name: 'Log activity' }).click();
  const form = page.getByRole('dialog', { name: 'Log activity' });
  await form.getByRole('radio', { name: type }).check();
  await form.getByLabel(/^Description/).fill(description);
  if (followUp) await form.getByLabel('Follow-up date').fill(followUp);
  await form.getByRole('button', { name: 'Log activity' }).click();
  await expect(form).toBeHidden();
}

async function aDealWithContactAndOrg() {
  const api = await apiClient();
  const org = await api.post('/organizations', { name: uniqueName('Timeline Org') });
  const contact = await api.post('/contacts', { name: uniqueName('Timeline Person'), organization_id: org.id });
  const deal = await api.post('/deals', {
    name: uniqueName('Timeline deal'),
    organization_id: org.id,
    contact_id: contact.id,
    value: 20000,
    stage: 'proposal',
  });
  await api.dispose();
  return { org, contact, deal };
}

test('an activity logged on a contact shows at the top of their timeline', async ({ page }) => {
  const { contact } = await aDealWithContactAndOrg();
  await page.goto(`/contacts/${contact.id}`);
  const text = uniqueName('Called about the renewal');
  await logActivity(page, text);
  await expect(entries(page).first()).toContainText(text);
  await page.reload();
  await expect(entries(page).first()).toContainText(text);
  await expect(entries(page).first()).not.toContainText(`with ${contact.name}`); // logged here, so it doesn't say where
});

test("an activity logged on a deal shows in the deal's, the main contact's and the organization's timelines", async ({
  page,
}) => {
  const { org, contact, deal } = await aDealWithContactAndOrg();
  await page.goto(`/deals/${deal.id}`);
  const text = uniqueName('Sent the revised quote');
  await logActivity(page, text, 'Email');
  await expect(entries(page).first()).toContainText(text);

  await page.goto(`/contacts/${contact.id}`);
  await expect(entries(page).first()).toContainText(text);
  await expect(entries(page).first()).toContainText(`on ${deal.name}`);

  await page.goto(`/organizations/${org.id}`);
  await expect(entries(page).first()).toContainText(text);
  await expect(entries(page).first()).toContainText(`on ${deal.name}`);
});

test('entries can be edited and deleted, automatic ones included', async ({ page }) => {
  const { deal } = await aDealWithContactAndOrg();
  const api = await apiClient();
  await api.post(`/deals/${deal.id}/move`, { stage: 'negotiation' });
  await api.dispose();
  await page.goto(`/deals/${deal.id}`);
  const automatic = entries(page).filter({ hasText: 'Moved from Proposal to Negotiation' });
  await expect(automatic).toHaveCount(1);

  await automatic.hover();
  await automatic.getByRole('button', { name: 'Edit activity' }).click();
  const form = page.getByRole('dialog', { name: 'Edit activity' });
  await form.getByLabel(/^Description/).fill('Moved to Negotiation after the demo');
  await form.getByRole('button', { name: 'Save' }).click();
  const edited = entries(page).filter({ hasText: 'Moved to Negotiation after the demo' });
  await expect(edited).toHaveCount(1);
  await page.reload();
  await expect(edited).toHaveCount(1);

  await edited.hover();
  await edited.getByRole('button', { name: 'Delete activity' }).click();
  await expect(page.getByRole('alertdialog')).toContainText('Delete this activity?');
  await page.getByRole('alertdialog').getByRole('button', { name: 'Delete' }).click();
  await expect(edited).toHaveCount(0);
  await page.reload();
  await expect(page.getByText('No activity yet')).toBeVisible();
});

test('dragging a deal adds a stage-change entry, and winning one adds a became-customer entry', async ({ page }) => {
  const { contact, deal } = await aDealWithContactAndOrg();
  await page.goto('/pipeline');
  const card = page.locator('[data-stage] [data-deal-id]').filter({ hasText: deal.name });
  const target = page.locator('[data-stage=won] [data-deal-id]').first();
  const a = (await card.boundingBox())!;
  const b = (await target.boundingBox())!;
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await page.mouse.down();
  await page.mouse.move(a.x + a.width / 2 + 8, a.y + a.height / 2 + 6, { steps: 3 });
  await page.mouse.move(b.x + b.width / 2, b.y + b.height * 0.2, { steps: 20 });
  await page.waitForTimeout(150);
  await page.mouse.up();
  await expect(page.getByText('Moved to Won.')).toBeVisible();

  await page.goto(`/deals/${deal.id}`);
  await expect(entries(page).first()).toContainText('Moved from Proposal to Won');
  await page.goto(`/contacts/${contact.id}`);
  await expect(entries(page).filter({ hasText: `Became a customer when ${deal.name} was won` })).toHaveCount(1);
  await expect(entries(page).filter({ hasText: 'Moved from Proposal to Won' })).toContainText(`on ${deal.name}`);
});

test('a follow-up due in 3 days shows under Next 7 days; ticking removes it, and Undo brings it back', async ({
  page,
}) => {
  const { contact } = await aDealWithContactAndOrg();
  const due = new Date();
  due.setDate(due.getDate() + 3);
  const dueISO = `${due.getFullYear()}-${String(due.getMonth() + 1).padStart(2, '0')}-${String(due.getDate()).padStart(2, '0')}`;
  const text = uniqueName('Check in after the pilot');
  await page.goto(`/contacts/${contact.id}`);
  await logActivity(page, text, 'Call', dueISO);
  await expect(entries(page).first()).toContainText('Due in 3 days');

  await page.getByRole('navigation', { name: 'Sections' }).getByRole('link', { name: 'Dashboard' }).click();
  const followUps = page.getByRole('region', { name: 'Follow-ups' });
  const row = followUps.getByRole('listitem').filter({ hasText: text });
  await expect(row).toContainText('Due in 3 days');
  await expect(row).toContainText(`with ${contact.name}`);
  // Ticked, it leaves the list at once, so click rather than check (which waits to see it ticked).
  await row.getByRole('checkbox').click();
  await expect(row).toHaveCount(0);
  const message = page.getByText('Follow-up done.');
  await expect(message).toBeVisible();
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(followUps.getByRole('listitem').filter({ hasText: text })).toHaveCount(1);
  await page.reload();
  await expect(
    page.getByRole('region', { name: 'Follow-ups' }).getByRole('listitem').filter({ hasText: text }),
  ).toHaveCount(1);
});

test('a timeline shows 50 entries, then Show more', async ({ page }) => {
  const { deal } = await aDealWithContactAndOrg();
  const api = await apiClient();
  for (let i = 0; i < 55; i++) {
    const minute = String(i).padStart(2, '0');
    await api.post('/activities', {
      deal_id: deal.id,
      description: `Entry ${minute}`,
      occurred_at: `2026-06-01T09:${minute}:00`,
    });
  }
  await api.dispose();
  await page.goto(`/deals/${deal.id}`);
  await expect(entries(page)).toHaveCount(50);
  await expect(entries(page).first()).toContainText('Entry 54');
  await timeline(page).getByRole('button', { name: 'Show more' }).click();
  await expect(entries(page)).toHaveCount(55);
  await expect(entries(page).last()).toContainText('Entry 00');
  await expect(timeline(page).getByRole('button', { name: 'Show more' })).toBeHidden();
});
