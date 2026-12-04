/**
 * Criterion 7: a screenshot of every screen at 1520px and 1280px, in light and dark mode, the sign-in
 * screen, the top bar's search results and the open menu included, saved to test-results/screens/
 * to compare by eye with mockup 4 and the spec's dark colors. The rail shrinks below 1360px, and
 * nothing overlaps at 1024px.
 */
import type { Page } from '@playwright/test';
import type { DealPage } from '../frontend/src/api/types';
import { expect, expectMode, test } from './fixtures';
import { apiClient, reseed } from './helpers';

test.beforeAll(() => {
  reseed();
});

type Screen = { name: string; path: string; ready: (page: Page) => Promise<void> };

async function screens(): Promise<Screen[]> {
  const api = await apiClient();
  const deal = (await api.get<DealPage>('/deals?sort=value&dir=desc')).items.find(
    (d) => d.contact && d.stage === 'negotiation',
  )!;
  await api.dispose();
  const heading = (text: string) => async (page: Page) => {
    await expect(page.getByRole('heading', { level: 1 })).toContainText(text);
  };
  return [
    {
      name: 'dashboard',
      path: '/',
      ready: async (page) => void (await expect(page.getByRole('img', { name: /^Sales funnel/ })).toBeVisible()),
    },
    {
      name: 'organizations',
      path: '/organizations',
      ready: async (page) => void (await expect(page.locator('tbody tr').first()).toBeVisible()),
    },
    { name: 'organization', path: `/organizations/${deal.organization!.id}`, ready: heading(deal.organization!.name) },
    {
      name: 'contacts',
      path: '/contacts',
      ready: async (page) => void (await expect(page.locator('tbody tr').first()).toBeVisible()),
    },
    { name: 'contact', path: `/contacts/${deal.contact!.id}`, ready: heading(deal.contact!.name) },
    {
      name: 'deals',
      path: '/deals',
      ready: async (page) => void (await expect(page.locator('tbody tr').first()).toBeVisible()),
    },
    { name: 'deal', path: `/deals/${deal.id}`, ready: heading(deal.name) },
    {
      name: 'pipeline',
      path: '/pipeline',
      ready: async (page) => void (await expect(page.locator('[data-stage=new] [data-deal-id]').first()).toBeVisible()),
    },
    { name: 'not-found', path: '/no-such-page', ready: heading('Page not found').bind(null) as never },
  ];
}

/** Whether two boxes overlap by more than a pixel. */
function overlaps(a: DOMRect | { x: number; y: number; width: number; height: number }, b: typeof a) {
  return a.x + a.width > b.x + 1 && b.x + b.width > a.x + 1 && a.y + a.height > b.y + 1 && b.y + b.height > a.y + 1;
}

for (const mode of ['light', 'dark'] as const) {
  test.describe(`in ${mode} mode`, () => {
    test.use({ mode });
    // Light mode's pictures keep their names; dark mode's end in -dark.
    const suffix = mode === 'dark' ? '-dark' : '';

    for (const width of [1520, 1280]) {
      test(`every screen at ${width}px`, async ({ page }) => {
        await page.setViewportSize({ width, height: 1000 });
        for (const screen of await screens()) {
          await page.goto(screen.path);
          if (screen.name === 'not-found')
            await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible();
          else await screen.ready(page);
          await expectMode(page, mode);
          await page.waitForTimeout(300);
          // The page scrolls inside <main>, under the top bar; grow the window to the content for one
          // picture of the whole screen.
          const height = await page.evaluate(() => {
            const main = document.querySelector('main') as HTMLElement;
            return Math.max(1000, Math.ceil(main.getBoundingClientRect().top + main.scrollHeight));
          });
          await page.setViewportSize({ width, height: screen.name === 'pipeline' ? 1000 : height });
          await page.screenshot({ path: `test-results/screens/${width}-${screen.name}${suffix}.png` });
          await page.setViewportSize({ width, height: 1000 });
        }
      });
    }

    test("the top bar's search results, at both widths", async ({ page }) => {
      for (const width of [1520, 1280]) {
        await page.setViewportSize({ width, height: 1000 });
        await page.goto('/');
        await expect(page.getByRole('img', { name: /^Sales funnel/ })).toBeVisible();
        await expectMode(page, mode);
        await page.getByRole('combobox', { name: 'Search' }).fill('an');
        await expect(page.getByRole('listbox', { name: 'Search results' })).toBeVisible();
        await page.keyboard.press('ArrowDown');
        await page.waitForTimeout(300);
        await page.screenshot({ path: `test-results/screens/${width}-search${suffix}.png` });
      }
      await page.getByRole('combobox', { name: 'Search' }).fill('zzqx');
      await expect(page.getByText('No matches for "zzqx"')).toBeVisible();
      await page.screenshot({ path: `test-results/screens/1280-search-no-matches${suffix}.png` });
    });

    test('the open menu, at both widths', async ({ page }) => {
      for (const width of [1520, 1280]) {
        await page.setViewportSize({ width, height: 1000 });
        await page.goto('/');
        await expect(page.getByRole('img', { name: /^Sales funnel/ })).toBeVisible();
        await expectMode(page, mode);
        await page.getByRole('banner').getByRole('button', { name: 'Robin Voss' }).click();
        await expect(page.getByRole('menu')).toBeVisible();
        // The menu fades in.
        await page.waitForTimeout(300);
        await page.screenshot({ path: `test-results/screens/${width}-menu${suffix}.png` });
      }
    });

    test.describe('signed out', () => {
      test.use({ signedInAs: null });

      test('the sign-in screen, at both widths and with its messages', async ({ page }) => {
        for (const width of [1520, 1280]) {
          await page.setViewportSize({ width, height: 1000 });
          await page.goto('/');
          const title = page.getByRole('heading', { level: 1, name: 'Sign in' });
          await expect(title).toBeVisible();
          await expectMode(page, mode);
          // The sign-in screen is a panel, and panels have no shadow.
          await expect(title.locator('..')).toHaveCSS('box-shadow', 'none');
          await page.screenshot({ path: `test-results/screens/${width}-sign-in${suffix}.png` });
        }
        await page.getByLabel('Email').fill('');
        await page.getByLabel('Password').fill('');
        await page.getByRole('button', { name: 'Sign in' }).click();
        await expect(page.getByText('Enter your password')).toBeVisible();
        await page.screenshot({ path: `test-results/screens/1280-sign-in-missing${suffix}.png` });
      });
    });
  });
}

test('the rail shrinks to its icons below 1360px, with the names as tooltips', async ({ page }) => {
  await page.setViewportSize({ width: 1520, height: 900 });
  await page.goto('/');
  const rail = page.locator('aside');
  const sections = page.getByRole('navigation', { name: 'Sections' });
  expect((await rail.boundingBox())!.width).toBe(216);
  await expect(page.getByRole('link', { name: 'Organizations' }).getByText('Organizations')).toBeVisible();

  await page.setViewportSize({ width: 1359, height: 900 });
  await expect.poll(async () => (await rail.boundingBox())!.width).toBe(72);
  await sections.getByRole('link', { name: 'Organizations' }).hover();
  await expect(page.getByRole('tooltip', { name: 'Organizations' })).toBeVisible();

  // Off the section first, in steps: jumped from in one move, Radix takes the pointer as still
  // heading for the open tooltip and opens no other.
  await page.mouse.move(700, 450, { steps: 10 });
  await expect(page.getByRole('tooltip')).toHaveCount(0);
  await sections.getByRole('link', { name: 'Pipeline' }).hover();
  await expect(page.getByRole('tooltip', { name: 'Pipeline' })).toBeVisible();
});

test('nothing overlaps at 1024px', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 800 });
  for (const screen of await screens()) {
    await page.goto(screen.path);
    if (screen.name === 'not-found') await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible();
    else await screen.ready(page);
    // Nothing runs off the side of the page.
    const sideways = await page.evaluate(() => {
      const main = document.querySelector('main') as HTMLElement;
      return {
        main: main.scrollWidth - main.clientWidth,
        page: document.documentElement.scrollWidth - window.innerWidth,
      };
    });
    expect(sideways, `${screen.name} scrolls sideways`).toEqual({ main: 0, page: 0 });
    // No text or chip spills out of its box: a figure past its panel's edge, a title under a button.
    const spills = await page.evaluate(() => {
      const out: string[] = [];
      for (const el of Array.from(document.querySelectorAll('main *'))) {
        if (el.closest('svg') || el.closest('table')) continue;
        const style = getComputedStyle(el);
        if (style.overflowX !== 'visible' || style.display === 'inline') continue;
        if (el.clientWidth > 0 && el.scrollWidth > el.clientWidth + 1)
          out.push(`"${(el.textContent ?? '').trim().slice(0, 40)}" is ${el.scrollWidth - el.clientWidth}px too wide`);
      }
      return out;
    });
    expect(spills, `${screen.name}: content spills out of its box`).toEqual([]);
    // The things across the top of the page don't sit on each other.
    const boxes = await page
      .locator(
        'main header h1, main header button, main header a, main header dl, main header [role=img], main [role=searchbox], main [role=radiogroup]',
      )
      .evaluateAll((els) =>
        els
          .map((el) => ({
            text: (el.textContent ?? el.getAttribute('aria-label') ?? '').trim().slice(0, 30),
            box: el.getBoundingClientRect(),
          }))
          .filter((x) => x.box.width > 0 && x.box.height > 0)
          .map((x) => ({ text: x.text, box: { x: x.box.x, y: x.box.y, width: x.box.width, height: x.box.height } })),
      );
    for (let i = 0; i < boxes.length; i++) {
      for (let j = i + 1; j < boxes.length; j++) {
        const a = boxes[i].box;
        const b = boxes[j].box;
        const inside = (p: typeof a, q: typeof a) =>
          p.x >= q.x - 1 &&
          p.y >= q.y - 1 &&
          p.x + p.width <= q.x + q.width + 1 &&
          p.y + p.height <= q.y + q.height + 1;
        if (inside(a, b) || inside(b, a)) continue; // a button inside a header, say
        expect(overlaps(a, b), `${screen.name}: "${boxes[i].text}" overlaps "${boxes[j].text}"`).toBe(false);
      }
    }
    await page.screenshot({ path: `test-results/screens/1024-${screen.name}.png` });
  }
});
