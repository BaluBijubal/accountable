/**
 * Criterion 2: signing in and out (SI1, SI2, SI4, SI6). Signed out, every address shows the sign-in
 * screen and every API route but health and config answers 401. Signing in opens the address asked
 * for, and a missing email or password says so. Sign out, in the menu, signs out every tab, and the
 * next person sees nothing of the last one's. Under `npm run dev` the sign-in is the stand-in,
 * which starts filled in with Robin Voss.
 */
import { readFileSync } from 'node:fs';
import { request as playwrightRequest, type Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { API, delayApi, rail, reseed } from './helpers';

test.beforeAll(() => {
  reseed();
});

test.use({ signedInAs: null });

const ADDRESSES = [
  '/',
  '/organizations',
  '/organizations/1',
  '/contacts',
  '/contacts/1',
  '/deals',
  '/deals/1',
  '/pipeline',
];

const signInScreen = (page: Page) => page.getByRole('heading', { level: 1, name: 'Sign in' });

/** Every route in the API's own description, with any id in it set to 1. */
function apiRoutes(): [string, string][] {
  const description = JSON.parse(readFileSync('frontend/openapi.json', 'utf8')) as {
    paths: Record<string, Record<string, unknown>>;
  };
  return Object.entries(description.paths).flatMap(([template, operations]) =>
    Object.keys(operations).map(
      (method) => [method.toUpperCase(), template.replace(/^\/api/, '').replace(/\{[^}]+\}/g, '1')] as [string, string],
    ),
  );
}

test('signed out, every address shows the sign-in screen in place of Accountable', async ({ page }) => {
  for (const address of [...ADDRESSES, '/no-such-page']) {
    await page.goto(address);
    await expect(signInScreen(page), address).toBeVisible();
    await expect(rail(page)).toHaveCount(0);
    expect(new URL(page.url()).pathname).toBe(address);
  }
  await expect(page.getByText('No account? Ask whoever runs Accountable to add you.')).toBeVisible();
});

test('signed out, every API route but health and config answers 401', async () => {
  const signedOut = await playwrightRequest.newContext();
  const routes = apiRoutes();
  expect(routes.length).toBeGreaterThan(30);
  for (const [method, path] of routes) {
    const reply = await signedOut.fetch(`${API}${path}`, { method, data: method === 'GET' ? undefined : {} });
    if (path === '/health' || path === '/config') expect(reply.status(), `${method} ${path}`).toBe(200);
    else {
      expect(reply.status(), `${method} ${path}`).toBe(401);
      expect(await reply.json()).toEqual({ detail: 'Sign in to continue' });
    }
  }
  // A stand-in's token with no email in it is refused too.
  const reply = await signedOut.get(`${API}/me`, { headers: { Authorization: 'Bearer local:robin' } });
  expect(reply.status()).toBe(401);
  await signedOut.dispose();
});

test('signing in opens the address asked for, with one click in local mode (SI1, SI6)', async ({ page }) => {
  await page.goto('/pipeline');
  await expect(signInScreen(page)).toBeVisible();
  await expect(page.getByLabel('Email')).toHaveValue('robin@example.com');
  await expect(page.getByLabel('Password')).toHaveValue('stand-in');

  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Pipeline' })).toBeVisible();
  expect(new URL(page.url()).pathname).toBe('/pipeline');

  // The session lasts through a reload (SI4).
  await page.reload();
  await expect(page.getByRole('heading', { level: 1, name: 'Pipeline' })).toBeVisible();
});

test('a missing email or password says so beside the field (SI2)', async ({ page }) => {
  await page.goto('/contacts');
  await page.getByLabel('Email').fill('');
  await page.getByLabel('Password').fill('');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByLabel('Email')).toHaveAccessibleDescription('Enter your email');
  await expect(page.getByLabel('Password')).toHaveAccessibleDescription('Enter your password');
  await expect(signInScreen(page)).toBeVisible();

  await page.getByLabel('Email').fill('sam@example.com');
  await page.getByLabel('Password').fill('anything');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Contacts' })).toBeVisible();
});

const initials = (page: Page, name: string) => page.getByRole('banner').getByRole('button', { name });

async function signOut(page: Page, name = 'Robin Voss') {
  await initials(page, name).click();
  await page.getByRole('menuitem', { name: 'Sign out' }).click();
}

test('Sign out shows the sign-in screen in this tab and in another, and a reload stays signed out (SI4)', async ({
  page,
  context,
}) => {
  await page.goto('/deals');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Deals' })).toBeVisible();
  const other = await context.newPage();
  await other.goto('/pipeline');
  await expect(other.getByRole('heading', { level: 1, name: 'Pipeline' })).toBeVisible();

  await signOut(page);
  await expect(signInScreen(page)).toBeVisible();
  await expect(signInScreen(other)).toBeVisible();
  expect(new URL(page.url()).pathname).toBe('/deals');

  await page.reload();
  await expect(signInScreen(page)).toBeVisible();
  await other.reload();
  await expect(signInScreen(other)).toBeVisible();
  await other.close();
});

test("the next person to sign in on the browser sees none of the last one's data (SI4)", async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(initials(page, 'Robin Voss')).toHaveText('RV');
  await expect(page.getByRole('img', { name: /^Sales funnel/ })).toBeVisible();
  await signOut(page);

  // Every answer is held back, so anything on screen before they come is what the browser kept.
  await delayApi(page, 1500, ['GET']);
  await page.getByLabel('Email').fill('tess@example.com');
  await page.getByLabel('Password').fill('stand-in');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Dashboard' })).toBeVisible();
  await expect(page.getByRole('banner').getByRole('button')).toHaveCount(0);
  await expect(page.getByRole('img', { name: /^Sales funnel/ })).toHaveCount(0);

  await expect(initials(page, 'Tess Marsh')).toHaveText('TM');
  await expect(page.getByRole('img', { name: /^Sales funnel/ })).toBeVisible();
});
