import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { makeQueryClient } from '../api/queryClient';
import { routes } from '../App';
import { fakeApi } from '../test/fakeApi';
import { renderWithApp } from '../test/render';
import { Shell } from './Shell';
import { TooltipProvider } from './Tooltip';

function renderAt(path: string) {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  render(
    <QueryClientProvider client={makeQueryClient()}>
      <TooltipProvider>
        <RouterProvider router={router} />
      </TooltipProvider>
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

  it('has the light and dark toggle at the foot of the rail, after the five sections (SH7)', () => {
    renderAt('/');
    const rail = screen.getByRole('complementary');
    const sections = within(rail).getByRole('navigation', { name: 'Sections' });
    const toggle = within(rail).getByRole('button', { name: 'Dark mode' });
    expect(sections.compareDocumentPosition(toggle) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(sections).not.toContainElement(toggle);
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
    const user = userEvent.setup();
    const { router } = renderWithApp(<Shell />, '/deals');
    await user.click(screen.getByRole('link', { name: 'Accountable, go to the Dashboard' }));
    expect(router.state.location.pathname).toBe('/');
  });

  it("starts loading a section's data as its link is pointed at, pressed or focused", async () => {
    const user = userEvent.setup();
    const requests = fakeApi({});
    renderWithApp(<Shell />, '/');
    await user.hover(screen.getByRole('link', { name: 'Deals' }));
    expect(requests.map((r) => r.path)).toEqual(['/api/deals?sort=close_date&dir=asc&page=1']);
  });

  it('names the sections beside their icons on a wide screen, with no tooltips', async () => {
    const user = userEvent.setup();
    windowIsNarrow(false);
    renderWithApp(<Shell />, '/');
    await user.tab();
    await user.tab();
    expect(screen.getByRole('link', { name: 'Dashboard' })).toHaveFocus();
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
  });

  it("shows a section's name as a tooltip when the rail is narrow", async () => {
    const user = userEvent.setup();
    windowIsNarrow(true);
    renderWithApp(<Shell />, '/');
    await user.tab();
    await user.tab();
    await user.tab();
    expect(screen.getByRole('link', { name: 'Organizations' })).toHaveFocus();
    expect(await screen.findByRole('tooltip')).toHaveTextContent('Organizations');
  });
});
