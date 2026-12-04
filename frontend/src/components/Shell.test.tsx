import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { makeQueryClient } from '../api/queryClient';
import { routes } from '../App';
import { SessionContext } from '../auth/SessionProvider';
import { fakeApi } from '../test/fakeApi';
import { renderWithApp } from '../test/render';
import { fakeSession } from '../test/session';
import { Shell } from './Shell';
import { TooltipProvider } from './Tooltip';

function renderAt(path: string) {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  render(
    <QueryClientProvider client={makeQueryClient()}>
      <SessionContext.Provider value={fakeSession()}>
        <TooltipProvider>
          <RouterProvider router={router} />
        </TooltipProvider>
      </SessionContext.Provider>
    </QueryClientProvider>,
  );
}

/** Makes the window narrower than 1360px, or not. */
function windowIsNarrow(narrow: boolean) {
  vi.spyOn(window, 'matchMedia').mockImplementation(
    (query) =>
      ({
        matches: narrow && query === '(max-width: 1359px)',
        media: query,
        addEventListener: () => {},
        removeEventListener: () => {},
      }) as unknown as MediaQueryList,
  );
}

// No backend: every request gets a 404, so no screen thinks Accountable has stopped.
beforeEach(() => {
  fakeApi({});
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('Shell', () => {
  it('opens on the Dashboard with the five sections in the rail', () => {
    renderAt('/');
    const nav = screen.getByRole('navigation', { name: 'Sections' });
    const links = Array.from(nav.querySelectorAll('a')).map((a) => a.textContent);
    expect(links).toEqual(['Dashboard', 'Organizations', 'Contacts', 'Deals', 'Pipeline']);
    expect(screen.getByRole('heading', { level: 1, name: 'Dashboard' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Dashboard' })).toHaveAttribute('aria-current', 'page');
  });

  it('has your initials at the right of the top bar, after the search, and nothing under the sections (SH8, SH10)', async () => {
    fakeApi({ 'GET /api/me': { name: 'Robin Voss', email: 'robin@example.com' } });
    renderAt('/');
    const search = screen.getByRole('combobox', { name: 'Search' });
    const bar = search.closest('header')!;
    const initials = await within(bar).findByRole('button', { name: 'Robin Voss' });
    expect(initials).toHaveTextContent(/^RV$/);
    expect(search.compareDocumentPosition(initials) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    // The theme lives in the menu now: the rail holds the mark and the sections, and no button.
    expect(within(screen.getByRole('complementary')).queryByRole('button')).not.toBeInTheDocument();
  });

  it('runs a top bar beside the rail, above the page, with the search in it (SH8)', () => {
    renderAt('/');
    // jsdom calls every <header> a banner, the page's own included, so the bar is found from its search.
    const bar = screen.getByRole('combobox', { name: 'Search' }).closest('header')!;
    const page = screen.getByRole('main');
    expect(bar).toBeInTheDocument();
    expect(screen.getByRole('complementary')).not.toContainElement(bar);
    expect(page).not.toContainElement(bar);
    expect(bar.compareDocumentPosition(page) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('marks the current section on a record page', () => {
    renderAt('/pipeline');
    expect(screen.getByRole('link', { name: 'Pipeline' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: 'Dashboard' })).not.toHaveAttribute('aria-current');
  });

  it('shows Page not found for an unknown address', () => {
    renderAt('/nowhere');
    expect(screen.getByRole('heading', { name: 'Page not found' })).toBeInTheDocument();
  });

  it("keeps a section current on its records' pages", () => {
    renderWithApp(<Shell />, '/organizations/12');
    expect(screen.getByRole('link', { name: 'Organizations' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: 'Dashboard' })).not.toHaveAttribute('aria-current');
  });

  it('goes to the Dashboard from the Accountable mark', async () => {
    const user = userEvent.setup({ delay: null });
    const { router } = renderWithApp(<Shell />, '/deals');
    await user.click(screen.getByRole('link', { name: 'Accountable, go to the Dashboard' }));
    expect(router.state.location.pathname).toBe('/');
  });

  it("starts loading a section's data as its link is pointed at, pressed or focused", async () => {
    const user = userEvent.setup({ delay: null });
    const requests = fakeApi({});
    renderWithApp(<Shell />, '/');
    await user.hover(screen.getByRole('link', { name: 'Deals' }));
    // The menu asks who you are as the shell opens, whatever the pointer does.
    const asked = requests.map((r) => r.path).filter((path) => path !== '/api/me');
    expect(asked).toEqual(['/api/deals?sort=close_date&dir=asc&page=1']);
  });

  it('names the sections beside their icons on a wide screen, with no tooltips', async () => {
    const user = userEvent.setup({ delay: null });
    windowIsNarrow(false);
    renderWithApp(<Shell />, '/');
    await user.tab();
    await user.tab();
    expect(screen.getByRole('link', { name: 'Dashboard' })).toHaveFocus();
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
  });

  it("shows a section's name as a tooltip when the rail is narrow", async () => {
    const user = userEvent.setup({ delay: null });
    windowIsNarrow(true);
    renderWithApp(<Shell />, '/');
    await user.tab();
    await user.tab();
    await user.tab();
    expect(screen.getByRole('link', { name: 'Organizations' })).toHaveFocus();
    expect(await screen.findByRole('tooltip')).toHaveTextContent('Organizations');
  });
});
